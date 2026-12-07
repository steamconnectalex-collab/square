'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const settings = fs.readFileSync('site/settings-pages.js', 'utf8');
const runtime = fs.readFileSync('site/settings.js', 'utf8');

assert.match(settings, /Notification\.permission === 'granted'/, 'settings must report granted browser permission');
assert.match(settings, /Notification\.permission === 'denied'/, 'settings must explain blocked browser permission');
assert.match(settings, /Notification\.requestPermission\(\)/, 'enabling desktop notifications must request permission');
assert.match(settings, /if \(r !== 'granted' && P\('n_desktop'\)\)/, 'a denied request must disable the preference only while it is still enabled');
assert.match(settings, /data-sa="notif-test"/, 'the page must expose a test action only when notifications are available');
assert.match(settings, /SET\.acts\['notif-test'\]/, 'the test action must be implemented');
assert.match(settings, /Notification\.permission !== 'granted'/, 'the test action must enforce browser permission');
assert.match(runtime, /Notification\.permission !== 'granted'/, 'runtime notifications must never bypass browser permission');
assert.match(runtime, /!P\('n_desktop'\)/, 'runtime notifications must respect the account preference');
assert.match(runtime, /P\('n_preview'\) \? String\(body \|\| ''\)/, 'message previews must respect the privacy preference');
console.log('Notifications permission contract: OK');
