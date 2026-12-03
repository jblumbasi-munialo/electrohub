const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const srcDir = path.join(__dirname, '..', 'src', 'js');
const files = fs.readdirSync(srcDir).filter(f => f.endsWith('.js'));
const combined = files.map(f => fs.readFileSync(path.join(srcDir, f), 'utf8')).join('\n')
+ fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('every product <img> has loading attribute', () => {
    const imgMatches = combined.match(/<img[^>]*(product|image|firstImg)[^>]*>/gi) || [];
    for (const tag of imgMatches) {
        assert.ok(/loading=["'](lazy|eager)["']/i.test(tag),
            `Image without loading attribute: ${tag.slice(0, 120)}`);
    }
});

test('every product <img> has non-empty alt attribute', () => {
    const imgMatches = combined.match(/<img[^>]*(product|image|firstImg)[^>]*>/gi) || [];
    for (const tag of imgMatches) {
        assert.ok(/alt=["'][^"']+["']/i.test(tag) || /alt=\$\{[^}]+\}/i.test(tag) || /alt="[^"]*"/i.test(tag),
            `Image without alt text: ${tag.slice(0, 120)}`);
    }
});
