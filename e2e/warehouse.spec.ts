import {randomUUID} from 'node:crypto'
import {expect, test, type APIRequestContext, type Page} from 'playwright/test'

type Role = 'ADMIN' | 'AUDITOR' | 'TECHNICIAN'
type Credential = {username: string; password: string}
const api = (process.env.API_BASE_URL || process.env.VITE_API_BASE_URL || process.env.REACT_APP_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')

function credentials(role: Role): Credential {
  const username = process.env[`EVAL_${role}_USERNAME`]
  const password = process.env[`EVAL_${role}_PASSWORD`]
  if (!username || !password) throw new Error(`Set EVAL_${role}_USERNAME and EVAL_${role}_PASSWORD.`)
  return {username, password}
}

async function signIn(page: Page, account: Credential) {
  await page.goto('./#/login')
  await page.getByLabel('Username').fill(account.username)
  await page.getByLabel('Password').fill(account.password)
  await page.getByRole('button', {name: 'Sign in'}).click()
  await expect(page.getByRole('heading', {name: 'Warehouse floor'})).toBeVisible()
}

async function bearer(request: APIRequestContext, account: Credential) {
  const response = await request.post(`${api}/api/auth/login/`, {data: account})
  expect(response.status()).toBe(200)
  const {token} = await response.json()
  return {Authorization: `Bearer ${token}`}
}

test('a technician can load and unload a pallet and a separate auditor sees both changes', async ({browser, page, request}) => {
  const auditorContext = await browser.newContext({baseURL: process.env.UI_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:5173'})
  const auditor = await auditorContext.newPage()
  const technician = credentials('TECHNICIAN')
  const id = randomUUID().slice(0, 8).toUpperCase()
  const number = `TEST-${id}`
  let location: string | undefined

  try {
    await signIn(page, technician)
    await signIn(auditor, credentials('AUDITOR'))
    await expect(auditor.getByRole('button', {name: 'Load pallet'})).toHaveCount(0)
    const auditorHeader = await bearer(request, credentials('AUDITOR'))
    expect((await request.post(`${api}/api/warehouse/load/`, {
      headers: auditorHeader,
      data: {location: 'C2', number, barcode: `BC-${id}`, product: 'Test bearing', quantity: 7},
    })).status()).toBe(403)

    const free = page.getByRole('button', {name: /^[A-E][1-5] Free$/}).first()
    await expect(free).toBeVisible()
    location = (await free.getAttribute('aria-label'))!.split(' ')[0]
    await expect(auditor.getByRole('button', {name: `${location} Free`})).toBeVisible()
    await free.click()
    await page.getByRole('button', {name: 'Load here'}).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Pallet number').fill(number)
    await dialog.getByLabel('Barcode').fill(`BC-${id}`)
    await dialog.getByLabel('Item / product').fill('Test bearing')
    await dialog.getByLabel('Quantity').fill('7')
    await expect(dialog.getByLabel('Destination')).toHaveValue(location)
    await dialog.getByRole('button', {name: 'Confirm load'}).click()

    const occupied = auditor.getByRole('button', {name: `${location} Occupied`})
    await expect(occupied).toBeVisible({timeout: 5_000})
    await expect(page.getByRole('status')).toContainText(`${number} moved from A1 to ${location}.`)
    await occupied.click()
    await expect(auditor.getByText(number, {exact: true})).toBeVisible()
    await expect(auditor.getByText('7 units', {exact: true})).toBeVisible()

    await page.getByRole('button', {name: 'Unload pallet'}).click()
    await dialog.getByRole('button', {name: 'Confirm unload'}).click()
    await expect(auditor.getByRole('button', {name: `${location} Free`})).toBeVisible({timeout: 5_000})
    await expect(page.getByRole('status')).toContainText('left warehouse stock')
    await expect(auditor.getByText(number, {exact: true})).toHaveCount(0)
  } finally {
    await auditorContext.close()
    if (location) {
      const headers = await bearer(request, technician)
      const result = await request.get(`${api}/api/warehouse/`, {headers})
      const state = await result.json()
      const pallet = state.locations.find((slot: {pallet: {number: string} | null}) => slot.pallet?.number === number)?.pallet
      if (pallet) {
        const cleanup = await request.post(`${api}/api/warehouse/${location}/unload/`, {headers, data: {pallet_id: pallet.id}})
        expect(cleanup.status()).toBe(204)
      }
    }
  }
})

test('an admin can create a user, reassign the role, reset the password, and revoke access', async ({page, request}) => {
  await signIn(page, credentials('ADMIN'))
  await page.getByRole('link', {name: 'User access'}).click()
  await page.getByRole('button', {name: 'Create user'}).click()
  const username = `test_${randomUUID().slice(0, 8)}`
  const originalPassword = randomUUID()
  const newPassword = randomUUID()
  const dialog = page.getByRole('dialog')

  await dialog.getByLabel('Username').fill(username)
  await dialog.getByLabel('Password', {exact: false}).fill(originalPassword)
  await dialog.getByRole('button', {name: 'Create account'}).click()
  const row = page.getByRole('row').filter({hasText: username})
  await expect(row).toContainText('technician', {ignoreCase: true})
  const firstSession = await bearer(request, {username, password: originalPassword})

  await row.getByRole('button', {name: 'Change role'}).click()
  await dialog.getByLabel('Role').selectOption('auditor')
  await dialog.getByRole('button', {name: 'Save change'}).click()
  await expect(row).toContainText('auditor', {ignoreCase: true})
  expect((await request.get(`${api}/api/auth/session/`, {headers: firstSession})).status()).toBe(401)

  await row.getByRole('button', {name: 'Reset password'}).click()
  await dialog.getByLabel('Password', {exact: false}).fill(newPassword)
  await dialog.getByRole('button', {name: 'Save change'}).click()
  await expect(dialog).toHaveCount(0)
  expect((await request.post(`${api}/api/auth/login/`, {data: {username, password: originalPassword}})).status()).toBe(401)
  const newSession = await bearer(request, {username, password: newPassword})
  expect((await request.get(`${api}/api/dashboard/`, {headers: newSession})).status()).toBe(200)
  expect((await request.get(`${api}/api/accounts/`, {headers: newSession})).status()).toBe(403)

  await row.getByRole('button', {name: 'Revoke'}).click()
  await dialog.getByRole('button', {name: 'Save change'}).click()
  await expect(row).toContainText('Revoked')
  expect((await request.get(`${api}/api/auth/session/`, {headers: newSession})).status()).toBe(401)
  expect((await request.post(`${api}/api/auth/login/`, {data: {username, password: newPassword}})).status()).toBe(401)
})

test('an auditor can inspect the floor, shuttle and seven-day chart on a narrow screen', async ({page}) => {
  await page.setViewportSize({width: 375, height: 812})
  await signIn(page, credentials('AUDITOR'))
  const map = page.getByRole('region', {name: 'Location map'})
  await expect(map.getByRole('button')).toHaveCount(25)
  await expect(map.getByRole('button', {name: 'A1 Transfer'})).toBeVisible()
  expect(await map.evaluate(element => element.getBoundingClientRect().right)).toBeLessThanOrEqual(375)
  await page.getByRole('link', {name: 'Shuttle status'}).click()
  await expect(page.getByRole('heading', {name: 'SH-01'})).toBeVisible()
  await expect(page.locator('meter')).toHaveAttribute('value', '84')
  await page.getByRole('link', {name: 'Occupancy dashboard'}).click()
  await expect(page.getByRole('heading', {name: 'Last 7 days'})).toBeVisible()
  await expect(page.locator('.chart-day time')).toHaveCount(7)
  await expect(page.locator('.chart-source').last()).toHaveText('live')
  await expect(page.getByRole('link', {name: 'User access'})).toHaveCount(0)
})
