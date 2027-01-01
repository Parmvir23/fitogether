/* global document, getComputedStyle, innerWidth */
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import console from 'node:console'
import process from 'node:process'
import { URL, URLSearchParams } from 'node:url'
import { chromium, devices, webkit } from 'playwright'

const app = process.argv[2] ?? 'http://127.0.0.1:5195/fitogether/'
const unavailableApp = process.argv[3] ?? 'http://127.0.0.1:5197/'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const useWebKit = process.env.FITOGETHER_TEST_WEBKIT === '1'
const phoneBrowser = useWebKit ? await webkit.launch() : browser
const pageErrors = []
const fixedDate = new Date('2026-12-29T07:55:00Z')
const fixtures = ['admin', 'invitee'].map((role, index) => ({
  role,
  user: {
    id: `00000000-0000-4000-8000-00000000000${index + 1}`,
    aud: 'authenticated', email: `${role}@example.test`, role: 'authenticated', app_metadata: {},
    user_metadata: {}, created_at: '2026-12-01T00:00:00Z',
  },
  familyId: `10000000-0000-4000-8000-00000000000${index + 1}`,
  profile: index ? null : { age: null, gender: 'man', setup_completed_at: fixedDate.toISOString() },
  name: index ? null : 'Trace Admin',
  preferences: null,
  program: null,
  password: index ? null : 'fixture-password-7',
}))
const base64 = value => Buffer.from(JSON.stringify(value)).toString('base64url')
const token = fixture => `${base64({alg:'HS256',typ:'JWT'})}.${base64({sub:fixture.user.id,exp:2000000000})}.fixture`
const session = fixture => ({ access_token: token(fixture), refresh_token: fixture.role, expires_in: 3600, token_type: 'bearer', user: fixture.user })
const errorResponse = { message: 'Fixture error' }
let invitations = 0
let pendingPreferenceRead = false
let releasePreferences
const waitForPreferences = new Promise(resolve => { releasePreferences = resolve })

async function supabaseFixture(route) {
  const request = route.request()
  const url = new URL(request.url())
  const { pathname } = url
  const verb = request.method()
  const body = request.postDataJSON()
  const origin = request.headers().origin ?? new URL(app).origin
  const headers = { 'access-control-allow-origin': origin,
    'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? '*',
    'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range' }
  const send = (json, status = 200) => route.fulfill({ status, headers, json })
  if (verb === 'OPTIONS') return route.fulfill({ status: 204, headers })
  const account = fixtures.find(fixture => request.headers().authorization === `Bearer ${token(fixture)}`)
  if (pathname === '/auth/v1/token') {
    const fixture = fixtures.find(item => item.user.email === body.email && item.password && item.password === body.password)
    return fixture ? send(session(fixture)) : send(errorResponse, 400)
  }
  if (pathname === '/auth/v1/verify') {
    const flow = body.type === 'invite' ? 'invite' : 'recovery'
    return body.token_hash === `${flow}-fixture` ? send(session(fixtures[1])) : send(errorResponse, 400)
  }
  if (pathname === '/auth/v1/recover') {
    assert.equal(url.searchParams.get('redirect_to'), app)
    return send({})
  }
  if (!account) return send(errorResponse, 401)
  if (pathname === '/auth/v1/user') {
    if (verb === 'PUT') account.password = body.password
    return send(account.user)
  }
  if (pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers })
  if (pathname.endsWith('/rpc/create_individual_profile')) {
    assert.ok(account.password)
    account.name = body.display_name
    return send(account.familyId)
  }
  if (pathname.endsWith('/rpc/can_invite_fitogether')) return send(account.role === 'admin')
  if (pathname.endsWith('/rpc/fitogether_admin_roster')) return send({accounts:[],invitations:[{
    id:'fixture-pending', email:'a-long-account-invitation-address-for-viewport-checks@example.test',
    expiresAt:fixedDate.toISOString(),
  }]})
  if (pathname.endsWith('/rpc/get_player_reports')) return send([])
  if (pathname.endsWith('/invite-family-member')) {
    if (account.role !== 'admin') return send(errorResponse, 403)
    invitations++
    return send({ message: 'Invitation sent' })
  }
  const familyFilter = url.searchParams.get('family_id') ?? body?.family_id
  if (familyFilter) assert.ok([account.familyId, 'eq.' + account.familyId].includes(familyFilter))
  if (pathname.endsWith('/family_members')) {
    assert.equal(url.searchParams.get('account_id'), 'eq.' + account.user.id)
    return send(account.name ? [{ family_id: account.familyId, member_key: 'you', display_name: account.name }] : [])
  }
  if (pathname.endsWith('/private_training_profiles')) {
    if (verb === 'POST') { account.profile = body; return send(null, 201) }
    return send(account.profile ? [account.profile] : [])
  }
  if (pathname.endsWith('/training_programs')) return send(account.program ?
    [{ id:account.program.id, status:'active', program_version:account.program.version, program:account.program }] : [])
  if (pathname.endsWith('/family_training_preferences')) {
    if (verb === 'GET' && account.role === 'invitee' && !account.profile) {
      pendingPreferenceRead = true
      await waitForPreferences
    }
    if (verb === 'POST') { account.preferences = body.preferences; return send(null, 201) }
    return send(account.preferences ? [{ member_key: 'you', preferences: account.preferences }] : [])
  }
  return send([])
}

async function open(width, timezoneId) {
  const mobile = width < 600
  const engine = mobile ? phoneBrowser : browser
  const device = mobile && useWebKit ? devices['iPhone 14'] : {}
  const page = await engine.newPage({ ...device, viewport: { width, height: 880 }, timezoneId })
  page.setDefaultTimeout(6000)
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.clock.setFixedTime(fixedDate)
  await page.route('https://fitogether.invalid/**', supabaseFixture)
  return page
}
async function navigate(page, name) {
  await page.locator('.topbar').waitFor()
  const menu = page.getByRole('button', { name: 'Open menu' })
  if (await menu.isVisible()) await menu.click()
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true }).click()
}
async function checkTextActions(page, name, fontSize = 15) {
  const small = await page.locator('.page-content :is(button.primary-button, button.secondary-button, button.subtle-link, button.text-link):visible')
    .evaluateAll((buttons, minimum) => buttons.filter(button =>
      parseFloat(getComputedStyle(button).fontSize) < minimum || button.getBoundingClientRect().height < 44
    ).map(button => ({label:button.textContent.trim(), font:getComputedStyle(button).fontSize, height:button.getBoundingClientRect().height})), fontSize)
  assert.deepEqual(small, [], name)
}
async function signIn(page, fixture) {
  await page.getByLabel('Email', { exact: true }).fill(fixture.user.email)
  await page.getByLabel('Password', { exact: true }).fill(fixture.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}
async function verifyFiveDays(page) {
  await navigate(page, 'Workouts')
  const chooser = page.getByLabel('Choose a workout day')
  for (const weekday of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']) {
    await chooser.getByRole('button', { name: `${weekday}, Strength` }).waitFor()
  }
  assert.equal(await chooser.getByRole('button', { name: /Rest/ }).count(), 2)
}
async function choosePassword(page, value) {
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('heading', { name: 'Choose a password.' }).waitFor()
  assert.equal(new URL(page.url()).hash, '')
  await page.reload()
  await page.getByLabel('New password', { exact: true }).fill(value)
  await page.getByLabel('Confirm password', { exact: true }).fill(value)
  await page.getByRole('button', { name: 'Save password' }).click()
}

try {
  const missing = await browser.newPage()
  await missing.goto(unavailableApp)
  await missing.getByRole('heading', { name: 'Sign-in unavailable.' }).waitFor()
  assert.equal(await missing.getByText('Set up your training').count(), 0)

  const desktop = await open(1440, 'America/New_York')
  await desktop.goto(app)
  fixtures[0].program = await desktop.evaluate(async date => {
    const { generateTrainingProgram } = await import('./src/trainingProgram.ts')
    const { defaultPreferences } = await import('./src/training.ts')
    return { ...generateTrainingProgram(defaultPreferences, [], 'you', 'fixture', new Date(date)).program, status:'active' }
  }, fixedDate.toISOString())
  const previousProgram = JSON.stringify(fixtures[0].program)
  await desktop.getByRole('heading', { name: 'Welcome back.' }).waitFor()
  assert.equal(await desktop.getByText('Set up your training').count(), 0)
  await signIn(desktop, fixtures[0])
  await navigate(desktop, 'Admin')
  await desktop.getByRole('heading', { name: 'Invite a family member' }).waitFor()
  await desktop.getByLabel('Email address').fill(fixtures[1].user.email)
  await desktop.getByRole('button', { name: 'Send invitation' }).click()
  await desktop.getByRole('status').getByText('Invitation sent.').waitFor()
  assert.equal(invitations, 1)
  await checkTextActions(desktop, 'Desktop Admin', 14)
  await desktop.setViewportSize({ width:393, height:852 })
  await checkTextActions(desktop, 'Phone Admin')
  assert.equal(await desktop.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Admin')
  await desktop.setViewportSize({ width:1440, height:880 })
  await navigate(desktop, 'Settings')
  await desktop.getByLabel('Current fitness level').selectOption('starting')
  await desktop.getByLabel('Sessions per week').selectOption('5')
  await desktop.getByRole('button', { name: 'Save preferences' }).click()
  await desktop.getByText('Training profile saved.').waitFor()
  await desktop.reload()
  await verifyFiveDays(desktop)
  await desktop.getByText('Previewing your new training days.', { exact:false }).waitFor()
  assert.equal(JSON.stringify(fixtures[0].program), previousProgram)
  await navigate(desktop, 'Settings')

  const phone = await open(393, 'America/Los_Angeles')
  await phone.setViewportSize({ width:393, height:852 })
  await phone.goto(app + '#flow=invite&token_hash=invite-fixture')
  await phone.getByRole('heading', { name: 'Accept your invitation.' }).waitFor()
  await choosePassword(phone, 'fixture-phone-password-7')
  await phone.getByLabel('Player name').fill('Trace Invitee')
  await phone.getByRole('button', { name: 'Create profile' }).click()
  await phone.locator('.topbar').waitFor()
  await phone.waitForTimeout(150)
  assert.equal(pendingPreferenceRead, true)
  assert.equal(await phone.locator('.setup-form').count(), 0)
  releasePreferences()
  const setup = phone.locator('.setup-form')
  await setup.getByLabel('Gender').selectOption('woman')
  await setup.getByLabel('Current fitness level').selectOption('starting')
  await setup.getByLabel('Preferred session length').selectOption('30')
  await setup.getByLabel('Bodyweight only for now').check()
  await setup.getByLabel('Sessions per week').selectOption('5')
  await setup.getByRole('button', { name: 'Finish setup' }).click()
  await phone.getByText('Training profile saved.').waitFor()
  await phone.reload()
  await verifyFiveDays(phone)
  await navigate(phone, 'Settings')
  assert.equal(await phone.getByLabel('Gender').inputValue(), 'woman')
  assert.ok(await phone.getByLabel('Gender').evaluate(node => {
    const css = getComputedStyle(node)
    return css.appearance === 'none' && parseFloat(css.fontSize) >= 17 &&
      node.getBoundingClientRect().height >= 48 && css.backgroundImage.includes('svg+xml')
  }))
  await checkTextActions(phone, 'Settings')
  const checkbox = phone.getByRole('checkbox', {name:'Tuesday', exact:true})
  const checkedStyle = await checkbox.evaluate(node => {
    const css = getComputedStyle(node)
    if (css.appearance !== 'none' || node.getBoundingClientRect().width < 24 ||
      node.closest('label').getBoundingClientRect().height < 44) return null
    return css.backgroundImage
  })
  assert.ok(checkedStyle?.includes('svg+xml'))
  await checkbox.focus()
  await checkbox.press('Space')
  assert.equal(await checkbox.isChecked(), false)
  assert.equal(await checkbox.evaluate(node => getComputedStyle(node).backgroundImage), 'none')
  await checkbox.press('Space')
  assert.equal(await checkbox.isChecked(), true)
  await phone.getByLabel('Gender').selectOption('nonbinary')
  const settingsTabs = phone.getByRole('tablist', {name:'Settings sections'})
  await settingsTabs.getByRole('tab', {name:'Name', exact:true}).click()
  await phone.getByRole('tabpanel', {name:'Name'}).getByLabel('Display name').waitFor()
  assert.equal(await phone.getByRole('tabpanel').count(), 1)
  assert.equal(await phone.getByLabel('Gender').isVisible(), false)
  await settingsTabs.getByRole('tab', {name:'Name', exact:true}).press('ArrowLeft')
  assert.equal(await settingsTabs.getByRole('tab', {name:'Training', selected:true}).count(), 1)
  assert.equal(await phone.getByLabel('Gender').inputValue(), 'nonbinary')
  assert.ok(await phone.getByText('Advanced training preferences', {exact:true}).evaluate(node => parseFloat(getComputedStyle(node).fontSize) >= 19))

  await phone.getByText('Unsaved changes', { exact:true }).waitFor()
  phone.once('dialog', dialog => dialog.dismiss())
  await navigate(phone, 'Today')
  assert.equal(await phone.getByLabel('Gender').inputValue(), 'nonbinary')
  await phone.getByLabel('Workout split').selectOption('ppl')
  await phone.getByRole('button', { name: 'Save preferences' }).click()
  await phone.getByText('Training profile saved.').waitFor()
  assert.equal(await phone.getByRole('heading', { name: 'Invite a family member' }).count(), 0)
  await phone.reload()
  await navigate(phone, 'Workouts')
  const unavailable = phone.getByLabel('Choose a workout day').getByRole('button', { name: /Unavailable/ })
  await unavailable.first().waitFor()
  assert.equal(await unavailable.count(), 7)
  await navigate(phone, 'Reports')
  await phone.getByRole('heading', { name: 'Reports.' }).waitFor()
  await checkTextActions(phone, 'Reports')
  assert.equal(await phone.getByText('Friend connections are available in the signed-in app.').count(), 0)
  for (const [section, heading] of [['Today','Training hub.'],['Workouts','Workouts.'],['Mobility','Mobility.'],
    ['Library','Exercise Library.'],['Progress','Training progress.'],['Calendar','Your calendar.'],['Achievements','Badges.']]) {
    await navigate(phone, section)
    await phone.getByRole('heading', { name:heading, exact:true }).waitFor()
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, section)
    await checkTextActions(phone, section)
    if (section === 'Mobility') {
      assert.equal(await phone.locator('.mobility-routine-grid').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length), 2)
      const movements = phone.getByRole('list', {name:'Session movements'})
      await movements.locator('img').first().waitFor()
      assert.equal(await movements.locator('img').count(), await movements.getByRole('button', {name:/Open guide for/}).count())
    }
    if (section === 'Achievements') {
      const badges = phone.locator('.achievement-card')
      assert.equal(await badges.count(), 25)
      const first = badges.first()
      await first.getByRole('progressbar').waitFor()
      assert.ok(await first.locator('.badge-art').evaluate(node => node.getBoundingClientRect().width >= 78))
      assert.ok(await first.locator('p').evaluate(node => parseFloat(getComputedStyle(node).fontSize) >= 15))
      if (process.env.FITOGETHER_SCREENSHOTS) {
        await phone.screenshot({ path:`${process.env.FITOGETHER_SCREENSHOTS}/phone-achievements.png`, animations:'disabled', scale:'css' })
      }
    }
    if (section === 'Progress') {
      const table = phone.getByRole('region', {name:'Weekly training table'})
      assert.ok(await table.evaluate(node => {
        node.scrollLeft = node.scrollWidth
        return node.scrollLeft > 0
      }))
    }
  }
  await navigate(phone, 'Settings')
  assert.equal(await phone.getByLabel('Gender').inputValue(), 'nonbinary')
  assert.equal(await desktop.getByLabel('Gender').inputValue(), 'man')
  await phone.getByRole('tab', {name:'Account', exact:true}).click()
  await phone.getByRole('button', { name: 'Sign out', exact: true }).click()

  await phone.getByRole('button', { name: 'Forgot password?' }).click()
  await phone.getByLabel('Email', { exact: true }).fill(fixtures[1].user.email)
  await phone.getByRole('button', { name: 'Send reset link' }).click()
  await phone.getByText('If an account exists for this address', { exact: false }).waitFor()
  const defaultRecovery = new URL(app)
  defaultRecovery.hash = new URLSearchParams({
    type: 'recovery', access_token: token(fixtures[1]), refresh_token: fixtures[1].role,
  }).toString()
  await phone.goto(defaultRecovery.href)
  await choosePassword(phone, 'fixture-reset-password-7')
  await navigate(phone, 'Settings')
  await phone.getByRole('tab', {name:'Account', exact:true}).click()
  await phone.getByRole('button', { name: 'Sign out', exact: true }).click()
  await signIn(phone, fixtures[1])
  await phone.getByText('Welcome back, Trace Invitee.', { exact: false }).waitFor()
  await phone.getByRole('button', {name:'Choose avatar', exact:true}).click()
  await phone.getByRole('tabpanel', {name:'Appearance'}).getByRole('heading', {name:'Avatar & workout view'}).waitFor()
  await phone.getByRole('tab', {name:'Reminders', exact:true}).click()
  await phone.getByRole('tabpanel', {name:'Reminders'}).getByRole('heading', {name:'Workout cues'}).waitFor()
  assert.equal(await phone.getByRole('tabpanel').count(), 1)
  await navigate(desktop, 'Library')
  await desktop.getByRole('searchbox', {name:'Search exercises'}).fill('Thread and rotate')
  await desktop.getByRole('button', {name:'Open guide for Thread and rotate', exact:true}).click()
  const guide = desktop.getByRole('dialog', {name:'Thread and rotate'})
  const figure = guide.getByRole('img', {name:/start position/})
  await figure.waitFor()
  assert.ok(await figure.evaluate(async node => { await node.decode(); return node.naturalWidth > 0 }))
  await guide.getByRole('button', {name:'View 3D demo'}).click()
  await figure.waitFor()
  await guide.getByRole('button', {name:'Play',exact:true}).waitFor({timeout:15000})
  let releaseModel
  await desktop.route('**/clips/quadruped-thoracic-rotation-male.bin', async route => {
    await new Promise(resolve => { releaseModel = resolve })
    await route.abort()
  })
  await guide.getByLabel('Model').selectOption('male')
  await guide.getByRole('button', {name:'Retry 3D demo'}).waitFor({timeout:15000})
  releaseModel?.()
  await figure.waitFor()
  await guide.getByRole('heading', {name:'How to do it'}).waitFor()
  if (process.env.FITOGETHER_SCREENSHOTS) {
    await desktop.screenshot({ path:`${process.env.FITOGETHER_SCREENSHOTS}/desktop-guide.png`, animations:'disabled' })
    await navigate(phone, 'Settings')
    await phone.getByRole('tab', {name:'Training', exact:true}).click()
    await phone.locator('h1').scrollIntoViewIfNeeded()
    await phone.screenshot({ path:`${process.env.FITOGETHER_SCREENSHOTS}/phone-settings.png`, animations:'disabled', scale:'css' })
    const darkControl = await phone.getByLabel('Gender').evaluate(node => getComputedStyle(node).backgroundColor)
    await phone.getByRole('button', {name:'Switch to light mode'}).click()
    assert.notEqual(await phone.getByLabel('Gender').evaluate(node => getComputedStyle(node).backgroundColor), darkControl)
    await phone.screenshot({ path:`${process.env.FITOGETHER_SCREENSHOTS}/phone-settings-light.png`, animations:'disabled', scale:'css' })
  }
  assert.deepEqual(pageErrors, [])
  console.log(`Desktop Chromium and phone ${useWebKit ? 'WebKit' : 'Chromium'} fixtures passed: account gating, invite, password setup and recovery, private profile editing, five days after reload, delayed preference reads, page layouts, and the Thread and Rotate 3D fallback.`)
} finally {
  if (useWebKit) await phoneBrowser.close()
  await browser.close()
}
