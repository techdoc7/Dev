"""Browser integration checks. Run against a local Wildsignal server in demo mode.

Install playwright and its Chromium browser, then run: python tests/smoke.py
Set CHROME_PATH to use an existing Chrome installation instead.
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = os.getenv('WILDSIGNAL_URL', 'http://127.0.0.1:8000')


def check_reflection(page):
    # Sample the actual GPU submissions while panning at the overlook. A
    # skipped update or stale reflection camera fails even on fast hardware.
    samples = page.evaluate('''async () => {
      const g = survey, renderer = g.renderer;
      const original = renderer.render, quality = g.record.settings.quality;
      const result = [];
      let mirror;
      renderer.render = function(scene, camera) {
        original.call(this, scene, camera);
        if (scene !== g.scene) return;
        const dir = camera.getWorldDirection(g.point);
        if (camera !== g.camera) {
          mirror = {x:camera.position.x, y:camera.position.y, z:camera.position.z,
            dx:dir.x, dy:dir.y, dz:dir.z, triangles:this.info.render.triangles,
            width:this.getRenderTarget().width};
        } else {
          const p = camera.position;
          const aligned = mirror && Math.hypot(mirror.x-p.x, mirror.y+p.y, mirror.z-p.z,
            mirror.dx-dir.x, mirror.dy+dir.y, mirror.dz-dir.z) < .00001;
          result.push([g.record.settings.quality, !!aligned, mirror?.triangles, this.info.render.triangles,
            mirror?.width, p.x]);
          mirror = null;
        }
      };
      try {
        for (const mode of ['low', 'auto', 'high']) {
          g.record.settings.quality = mode;
          g.setQuality();
          for(let i=0; i<5; i++) await new Promise(requestAnimationFrame);
        }
      } finally {
        renderer.render = original;
        g.record.settings.quality = quality;
        g.setQuality();
      }
      return result;
    }''')
    for mode in ['low', 'auto', 'high']:
        frames = [frame for frame in samples if frame[0] == mode]
        assert len(frames) >= 4 and len({frame[5] for frame in frames}) > 1, frames
        assert all(aligned and 0 < cost < main / 3 for _, aligned, cost, main, _, _ in frames), frames
    assert samples[0][4] < samples[-1][4], samples
    print('PASS: consecutive camera-aligned lightweight reflections in all three quality modes', flush=True)


def check_skiff(page):
    label = page.evaluate("aimAt('Board survey skiff',8.15,54.1)")
    assert label == 'Board survey skiff', label
    page.keyboard.press('e')
    page.wait_for_function('survey.skiff.aboard')
    page.keyboard.down('w')
    page.wait_for_function('survey.skiff.hull.position.z < 47.5')
    page.keyboard.up('w')
    page.keyboard.press('e')
    assert page.evaluate('survey.skiff.aboard && !survey.skiff.landing()')
    page.keyboard.down('a')
    page.wait_for_function('survey.skiff.hull.rotation.y > .38')
    page.keyboard.up('a')
    page.keyboard.down('d')
    page.wait_for_function('survey.skiff.hull.rotation.y < .27')
    page.keyboard.up('d')
    page.keyboard.press('j')
    stopped = page.evaluate('survey.skiff.snapshot()')
    page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
    assert page.evaluate('survey.skiff.snapshot()') == stopped
    page.reload(wait_until='domcontentloaded')
    page.locator('#loading').wait_for(state='hidden', timeout=120000)
    page.locator('#play').click()
    page.wait_for_function('survey.skiff.aboard && document.pointerLockElement')
    assert page.evaluate('survey.skiff.snapshot()') == stopped
    page.keyboard.down('s')
    page.wait_for_function('survey.skiff.landing()')
    page.keyboard.up('s')
    page.keyboard.press('e')
    page.wait_for_function('!survey.skiff.aboard && survey.player.p.y >= 2.74')
    print('PASS: board from pier, row, steer both ways, pause, reload aboard, reverse and land', flush=True)


def check(page):
    # The instrumentation exists only in this isolated browser context.
    source = (ROOT / 'js/main.js').read_text(encoding='utf-8')
    source = source.replace('const game = new Expedition();', 'const game = window.survey = new Expedition();')
    page.route('**/js/main.js', lambda route: route.fulfill(body=source, content_type='application/javascript'))
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('response', lambda r: errors.append(f'{r.status}: {r.url}') if r.status >= 400 else None)
    page.goto(URL, wait_until='domcontentloaded')
    page.locator('#loading').wait_for(state='hidden', timeout=120000)
    check_reflection(page)
    page.locator('#next-view').click()
    assert page.locator('#view-name').inner_text() == 'Whisperwood'
    for _ in range(4):
        page.locator('#next-view').click()
    assert page.locator('#view-index').inner_text() == '01'
    page.locator('[data-panel="guide"]').first.click()
    assert 'Field guide' in page.locator('#panel-title').inner_text()
    page.locator('#close-panel').click()
    page.locator('nav [data-panel="settings"]').click()
    page.locator('#quality').select_option('low')
    page.locator('#sound-setting').click()
    assert page.evaluate('survey.audio.ctx.state') == 'running'
    page.locator('#close-panel').click()
    page.locator('nav [data-panel="journal"]').click()
    page.get_by_role('button', name='Pin The Sunken Archive', exact=True).click()
    page.locator('#finds-tab').click()
    assert page.locator('.find').count() == 6
    page.locator('#close-panel').click()
    page.locator('#play').click()
    page.wait_for_function('survey.companion.group.children.length && document.pointerLockElement')
    assert page.evaluate('survey.record.target') == 'ruins'
    page.keyboard.down('w')
    page.wait_for_function('survey.player.p.z < 75.6')
    page.keyboard.up('w')
    page.wait_for_function('survey.player.grounded')
    before = page.evaluate('survey.player.p.y')
    page.keyboard.press('Space')
    page.wait_for_function('survey.player.p.y > ' + str(before + .25))
    page.keyboard.press('c')
    page.get_by_role('button', name='Where should we explore next?').click()
    assert 'survey' in page.locator('.bubble.assistant').last.inner_text().lower()
    page.locator('#close-panel').click()
    page.keyboard.press('m')
    assert page.locator('#full-map').is_visible()
    page.locator('#close-panel').click()
    print('PASS: menu, settings, audio, journal, map, pointer lock, movement, jump, Wisp', flush=True)

    # Step to each site's approach and aim the actual first-person camera.
    # Every action below still uses the same crosshair raycast and E key as play.
    page.evaluate('''async()=>{
      const T=await import('three');
      window.aimAt=(label,x,z)=>{
        const g=survey,p=g.player;p.reset([x,z,0]);
        g.places.update(g.clock,0,p.p);g.scene.updateMatrixWorld(true);
        const item=g.places.interactives.find(o=>o.obj.visible && o.label()===label);
        if(!item)throw Error('Missing object: '+label);
        const target=new T.Box3().setFromObject(item.obj).getCenter(new T.Vector3());
        p.camera.lookAt(target);p.yaw=p.camera.rotation.y;p.pitch=p.camera.rotation.x;p.sync();
        g.hud();return g.interact()?.label()||'no target';
      };
    }''')

    def interact(label, x, z):
        actual = page.evaluate('([label,x,z])=>aimAt(label,x,z)', [label, x, z])
        assert actual == label, (label, actual)
        page.keyboard.press('e')

    interact('Collect Survey lens', 7, 56.2)
    interact('Collect Amber seed', -60, 50.1)
    interact('Examine sentinel', 26, 6.2)
    assert page.locator('#panel-title').inner_text() == 'Sentinel inscription'
    page.locator('#put-away').click()
    interact('Touch wave glyph', 30.8, 10.1)
    assert 'Sequence reset' in page.locator('#notice').inner_text()
    for index, name in enumerate(['leaf', 'wave', 'sun']):
        interact(f'Touch {name} glyph', 28 + index * 2.8, 10.1)
    assert page.evaluate('survey.record.items.has("seal")')
    interact('Collect Gilded astrolabe', 32, 1.1)
    interact('Open cottage door', 76, -37.4)
    assert not page.evaluate('survey.obstacles.hit(76,-39.4,survey.player.p.y+.1)')
    interact('Read keeper’s log', 76, -41)
    assert page.locator('#panel-title').inner_text() == 'The keeper’s log'
    page.locator('#put-away').click()
    interact('Open shutter', 81.2, -42)
    interact('Collect Star chart', -51, -71.7)
    assert page.evaluate('survey.record.percent') == 100
    print('PASS: all five discoveries, six finds, door, shutter, note, statue and glyph puzzle', flush=True)
    check_skiff(page)
    page.evaluate('document.exitPointerLock()')
    page.wait_for_selector('#resume-game')
    page.locator('#leave-game').click()
    assert page.locator('#pct').inner_text() == '100%'
    page.reload(wait_until='domcontentloaded')
    page.locator('#loading').wait_for(state='hidden', timeout=120000)
    assert page.evaluate('survey.record.percent') == 100
    assert page.locator('#play').inner_text().strip() == 'Resume world'
    page.set_viewport_size({'width': 390, 'height': 844})
    assert page.locator('#play').is_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors, errors
    print('PASS: pause, return to overview, persistent save, narrow layout, no console or asset errors')


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv('CHROME_PATH'),
                                             args=['--enable-unsafe-swiftshader'])
        try:
            check(browser.new_page(viewport={'width': 1152, 'height': 768}))
        finally:
            browser.close()
