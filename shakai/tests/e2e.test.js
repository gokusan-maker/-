/* =========================================================================
 * 画面の通しテスト（Playwright が必要）
 *   node tests/e2e.test.js
 * すべてのモードを一通り操作し、JavaScript のエラーが出ないことを確かめる。
 * ========================================================================= */
'use strict';
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) {
  const root = require('child_process').execSync('npm root -g').toString().trim();
  ({ chromium } = require(path.join(root, 'playwright')));
}
const URL = 'file://' + path.join(__dirname, '..', 'index.html');

(async () => {
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  p.on('dialog', d => d.accept());
  const step = async (name, fn) => {
    try { await fn(); }
    catch (e) {
      // どの要素を待っていたかも残す
      const lines = e.message.split('\n');
      const loc = lines.find(l => /waiting for locator|locator resolved/.test(l));
      errs.push(`${name}: ${lines[0]}${loc ? ' / ' + loc.trim() : ''}`);
    }
  };
  await p.goto(URL);

  await step('記述の判定', async () => {
    const r = await p.evaluate(() => {
      const f = window.__shakai.isTypedCorrect;
      return [f('青森', '青森県'), f(' 札幌市 ', '札幌市'), f('フランシスコ ザビエル', 'フランシスコ・ザビエル'),
        f('霞ケ浦', '霞ヶ浦'), f('ＵＮＥＳＣＯ', 'UNESCO'), !f('津', '津市'), !f('', '津市'), !f('岩手県', '青森県'),
        f('しんじこ', '宍道湖'), f('シンジコ', '宍道湖'), !f('しんじ', '宍道湖')];
    });
    if (r.some(x => !x)) throw new Error(JSON.stringify(r));
  });
  await step('全問題の選択肢', async () => {
    const bad = await p.evaluate(() => window.SHAKAI.UNITS.flatMap(u => u.items).filter(it => {
      for (let k = 0; k < 5; k++) {
        const c = window.__shakai.choicesFor(it);
        if (c.length !== 4 || new Set(c).size !== 4 || !c.includes(it.a)) return true;
      }
      return false;
    }).map(it => it.id));
    if (bad.length) throw new Error('選択肢がおかしい問題: ' + bad.join(', '));
  });
  await step('4択クイズ', async () => {
    await p.click('[data-mode=quiz]'); await p.click('#start');
    for (let i = 0; i < 10; i++) { await p.click('.choice[data-k="0"]'); await p.click('#next'); }
    await p.click('#home');
  });
  await step('わからない・おすすめ', async () => {
    await p.click('[data-mode=quiz]'); await p.click('#start'); await p.click('#idk');
    if (!(await p.$('.choice.correct'))) throw new Error('わからないで正解が表示されない');
    await p.click('.quit'); await p.click('#home');
    await p.click('[data-mode=rec]');
    if (!(await p.$('.choice'))) throw new Error('おすすめから出題されない');
    await p.click('.quit');   // 1問も答えていないのでそのままホームへ
  });
  await step('書いて答える', async () => {
    await p.click('[data-mode=write]'); await p.click('#start');
    await p.fill('#win', 'まちがい'); await p.click('button[type=submit]'); await p.click('.fix'); await p.click('#next');
    await p.click('#giveup'); await p.click('#next'); await p.click('.quit'); await p.click('#home');
  });
  await step('一問一答', async () => {
    await p.click('[data-mode=flash]'); await p.click('#start');
    await p.click('#reveal'); await p.click('#ok'); await p.click('.quit'); await p.click('#home');
  });
  await step('タイムアタック', async () => {
    await p.click('[data-mode=ta]'); await p.click('#start');
    for (let i = 0; i < 2; i++) { await p.click('.choice[data-k="1"]'); await p.waitForTimeout(1000); }
    await p.click('.quit');
  });
  await step('苦手復習・今日の復習', async () => {
    await p.click('[data-mode=weak]'); await p.click('.choice[data-k="0"]'); await p.click('.quit'); await p.click('#home');
    await p.evaluate(() => { const S = JSON.parse(localStorage['shakai-drill-v1']); Object.values(S.items).forEach(r => r.due = '2000-01-01'); localStorage['shakai-drill-v1'] = JSON.stringify(S); });
    await p.goto(URL);
    await p.click('[data-mode=due]'); await p.click('.choice[data-k="0"]'); await p.click('.quit'); await p.click('#home');
  });
  await step('年代ならべかえ', async () => {
    await p.click('[data-mode=sort]'); await p.click('[data-era=medieval]');
    for (let r = 0; r < 5; r++) { for (let k = 0; k < 4; k++) await p.click(`.event[data-k="${k}"]`); await p.click('#check'); await p.click('#next'); }
    await p.click('#home');
    await p.click('[data-mode=sort]'); await p.click('#ckind [data-k=nengo]'); await p.click('[data-era=all]');
    for (let i = 0; i < 10; i++) { await p.click('.choice[data-k="0"]'); await p.click('#next'); }
    await p.click('#home');
  });
  await step('白地図', async () => {
    for (const m of ['where', 'name', 'cap', 'region']) {
      await p.click('[data-mode="x:map"]'); await p.click(`[data-m=${m}]`);
      for (let i = 0; i < 10; i++) {
        if (m === 'where') await p.click('.jmap .tile[data-p="5"]'); else await p.click('.choice[data-k="0"]');
        await p.click('#next');
      }
      await p.click('#home');
    }
  });
  await step('白地図：ぜんぶ見つけよう', async () => {
    await p.click('[data-mode="x:map"]'); await p.click('[data-ch=landlocked]');
    const idx = await p.evaluate(() => window.SHAKAI_MAP.PREFS.filter(x => ['栃木県','群馬県','埼玉県','山梨県','長野県','岐阜県','滋賀県','奈良県'].includes(x.name)).map(x => x.i));
    await p.click('.jmap .tile[data-p="0"]');   // まちがい1回
    for (const k of idx) await p.click(`.jmap .tile[data-p="${k}"]`);
    if (!(await p.textContent('#fb')).includes('ぜんぶ見つけた')) throw new Error('完了しない');
    await p.click('#back'); await p.click('[data-ch=capdiff]');
    if (await p.$$eval('.jmap text', x => x.length) !== 47) throw new Error('県名が表示されていない');
    await p.click('#giveup'); await p.click('#back'); await p.click('[data-ch=region]'); await p.click('#giveup');
    await p.click('#back'); await p.click('#home');
  });
  await step('人物さかさクイズ', async () => {
    await p.click('[data-mode="x:persons"]'); await p.click('[data-u=h3]');
    for (let i = 0; i < 10; i++) { await p.click('.choice[data-k="0"]'); await p.click('#next'); }
    await p.click('#home');
  });
  await step('地図記号', async () => {
    for (const m of ['s2n', 'n2s']) {
      await p.click('[data-mode="x:symbols"]'); await p.click(`[data-m=${m}]`);
      for (let i = 0; i < 10; i++) { await p.click('.choice[data-k="2"]'); await p.click('#next'); }
      await p.click('#home');
    }
  });
  await step('グラフ読み取り', async () => {
    await p.click('[data-mode="x:graphs"]'); await p.click('#play');
    for (let i = 0; i < 8; i++) { await p.click('.choice[data-k="0"]'); await p.click('#next'); }
    await p.click('#home');
  });
  await step('雨温図', async () => {
    await p.click('[data-mode="x:climate"]'); await p.click('#play');
    for (let i = 0; i < 6; i++) { await p.click('.choice[data-k="0"]'); await p.click('#next'); }
    await p.click('#home');
  });
  await step('実力テスト', async () => {
    for (let round = 0; round < 2; round++) {
      await p.click('[data-mode="x:exam"]'); await p.click('[data-c=mini]');
      const n = await p.$$eval('.pal', x => x.length);
      if (n !== 15) throw new Error('ミニテストの問題数 ' + n);
      for (let i = 0; i < 14; i++) { await p.click('.choice[data-k="0"]'); await p.waitForTimeout(250); }
      await p.click('#submit');   // 1問残して提出（確認ダイアログは自動でOK）
      await p.waitForSelector('.field-scores');
      if (!/何年？|地図で色のついている|地図記号は|雨温図は/.test(await p.textContent('.review'))) throw new Error('資料問題が入っていない');
      await p.click('#back'); await p.click('#home');
    }
    // 何も答えずに提出 → まちがえた問題の復習（資料問題は入らない）を最後までとけること
    await p.click('[data-mode="x:exam"]'); await p.click('[data-c=mini]'); await p.click('#submit');
    await p.waitForSelector('.field-scores');
    const rn = +(await p.textContent('#retry')).match(/\d+/)[0];
    if (rn >= 15) throw new Error('やり直しに資料問題が入っている（' + rn + '問）');
    await p.click('#retry');
    for (let i = 0; i < rn; i++) { await p.click('.choice[data-k="0"]'); await p.click('#next'); }
    await p.waitForSelector('.result-top');
    await p.click('#home');
    // 分野をえらぶ：歴史だけ → 歴史の問題（と年号の資料問題）だけが出る
    await p.click('[data-mode="x:exam"]'); await p.click('#ex-field [data-f=his]'); await p.click('[data-c=mini]'); await p.click('#submit');
    await p.waitForSelector('.field-scores');
    const fs = await p.$$eval('.fs .tag', x => x.map(e => e.textContent));
    if (fs.join() !== '歴史') throw new Error('歴史だけのテストにほかの分野がまざる ' + fs.join());
    await p.click('#back'); await p.click('#ex-field [data-f=all]'); await p.click('#home');
    await p.click('[data-mode="x:exam"]');
    if (!(await p.$('.exam-chart'))) throw new Error('成績グラフがない');
    // 途中でホームにもどってもタイマーが画面を書きかえないこと
    await p.click('[data-c=mini]'); await p.click('#btn-home'); await p.waitForTimeout(600);
    if (!(await p.$('.stats'))) throw new Error('ホームにもどれない');
  });
  await step('赤シート', async () => {
    await p.click('[data-mode="x:notes"]'); await p.click('[data-u=g2]');
    const a = await p.$('.rs-a');
    const hidden = await a.evaluate(el => getComputedStyle(el).color === getComputedStyle(el).backgroundColor);
    if (!hidden) throw new Error('答えがかくれていない');
    await a.click();
    if (!(await a.evaluate(el => el.classList.contains('open')))) throw new Error('タップでめくれない');
    await p.click('#only'); await p.click('#hide'); await p.click('#quiz');
    await p.click('.choice[data-k="0"]'); await p.click('.quit'); await p.click('#home');
  });
  await step('学習レポート', async () => {
    // 問題文の長い問題をたくさんまちがえた状態にする
    await p.evaluate(() => {
      const S = JSON.parse(localStorage['shakai-drill-v1']);
      window.SHAKAI.UNITS.flatMap(u => u.items).sort((a, b) => b.q.length - a.q.length).slice(0, 40)
        .forEach(it => { S.items[it.id] = { c: 0, w: 5, s: 0, box: 0, due: '2000-01-01' }; });
      localStorage['shakai-drill-v1'] = JSON.stringify(S);
    });
    await p.goto(URL);
    await p.click('#btn-stats'); await p.click('#report');
    if (await p.$$eval('.rp-units tbody tr', x => x.length) !== 21) throw new Error('学習レポートの単元の行が21ではない');
    // A4 1枚に収まっていること（プレビューの縮小の影響を受けない offsetHeight で測る）
    const h = await p.$eval('.lp-page', el => el.offsetHeight / 3.7795);
    if (h > 297.5) throw new Error('学習レポートがA4をこえている ' + h.toFixed(0) + 'mm');
    await p.click('#back');
    if (!(await p.$('.forecast'))) throw new Error('レポートの「もどる」で記録の画面にもどらない');
    await p.click('#home');
  });
  await step('使い方', async () => {
    await p.click('[data-mode="x:help"]');
    if (await p.$$eval('.help-sec', x => x.length) < 5) throw new Error('使い方の項目が足りない');
    await p.click('#home');
  });
  await step('用語さくいん', async () => {
    await p.click('[data-mode="x:search"]'); await p.fill('#sq', 'りあす');
    await p.waitForTimeout(300);
    if (!(await p.textContent('#sres')).includes('リアス海岸')) throw new Error('ひらがなでリアス海岸が見つからない');
    await p.fill('#sq', 'びわこ'); await p.waitForTimeout(300);
    if (!(await p.textContent('#sres')).includes('琵琶湖')) throw new Error('読みで琵琶湖が見つからない');
    await p.fill('#sq', '条約'); await p.waitForTimeout(300); await p.click('#squiz');
    await p.click('.choice[data-k="0"]'); await p.click('.quit'); await p.click('#home');
  });
  await step('歴史年表', async () => {
    await p.click('[data-mode="x:timeline"]'); await p.click('#tl-hide'); await p.click('.tl-row[data-k="3"]');
    await p.click('#tl-quiz'); await p.click('[data-era=all]'); await p.click('.choice[data-k="0"]'); await p.click('.quit'); await p.click('#home');
  });
  await step('記録・設定', async () => {
    await p.click('#btn-stats'); await p.click('#print');
    await p.selectOption('#src', 'h3'); await p.click('#pcount [data-n="10"]'); await p.click('#shuffle');
    if (await p.$$eval('.sheet-list li', x => x.length) !== 10) throw new Error('プリントの問題数');
    await p.click('#home');
    await p.click('#btn-settings'); await p.click('#goal [data-g="10"]'); await p.click('#home');
    await p.click('#btn-settings'); await p.click('[data-key=big]'); await p.click('[data-key=big]');
    // 相棒モンスターを非表示にするとホームのカードが消え、もどすと出る
    await p.click('[data-key=monster]'); await p.click('#home');
    if (await p.$('#mon-card')) throw new Error('非表示にしても相棒カードが出る');
    await p.click('#btn-settings'); await p.click('[data-key=monster]'); await p.click('#home');
    if (!(await p.$('#mon-card'))) throw new Error('表示にもどしても相棒カードが出ない');
  });
  await step('ユーザーの切りかえとバッジ', async () => {
    p.removeAllListeners('dialog');
    p.on('dialog', d => d.type() === 'prompt' ? d.accept('あに') : d.accept());
    await p.click('#btn-settings'); await p.click('#adduser');
    if (!(await p.textContent('#who')).includes('あに')) throw new Error('ユーザーが追加されていない');
    const solvedNew = await p.evaluate(() => Object.keys(JSON.parse(localStorage['shakai-drill-v1:p2'] || '{"items":{}}').items).length);
    if (solvedNew !== 0) throw new Error('新しいユーザーの記録が空ではない');
    await p.click('[data-mode=quiz]'); await p.click('#start'); await p.click('.choice[data-k="0"]'); await p.click('.quit'); await p.click('#home');
    await p.click('#btn-stats');
    if (!(await p.$('.badge.got'))) throw new Error('はじめの一歩のバッジがない');
    await p.click('#btn-settings'); await p.click('[data-switch=p1]');
    const p1 = await p.evaluate(() => Object.keys(JSON.parse(localStorage['shakai-drill-v1']).items).length);
    if (p1 === 0) throw new Error('最初のユーザーの記録が消えた');
    await p.click('#btn-settings'); await p.click('[data-del=p2]');
    if (await p.evaluate(() => localStorage['shakai-drill-v1:p2'] !== undefined)) throw new Error('削除したユーザーの記録が残っている');
    p.removeAllListeners('dialog'); p.on('dialog', d => d.accept());
    await p.click('#home');
  });
  await step('不具合の再発防止', async () => {
    // こわれたバックアップを読みこんでも、アプリが動き続けること
    await p.click('#btn-settings');
    await p.setInputFiles('#file', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"items":{},"days":null,"sort":5,"ext":[]}') });
    await p.waitForSelector('.stats');
    await p.reload(); await p.waitForSelector('.stats');
    await p.evaluate(() => localStorage['shakai-drill-v1'] = '{"items":null,"days":null}');
    await p.reload(); await p.waitForSelector('.stats');
    // 「正解にする」で連続正解が失われないこと（g1の全問を3回連続正解にしておく）
    await p.evaluate(() => {
      const S = JSON.parse(localStorage['shakai-drill-v1']);
      S.pref = { units: ['g1'], count: 10 };
      window.SHAKAI.UNITS.find(u => u.id === 'g1').items.forEach(it => { S.items[it.id] = { c: 3, w: 0, s: 3, box: 3, due: '2000-01-01' }; });
      localStorage['shakai-drill-v1'] = JSON.stringify(S);
    });
    await p.reload();
    await p.click('[data-mode=write]'); await p.click('#start');
    const qid = await p.evaluate(() => window.__shakai.idOf(document.querySelector('.qt').textContent));
    await p.fill('#win', 'まちがい'); await p.click('button[type=submit]'); await p.click('.fix');
    const r = await p.evaluate(q => JSON.parse(localStorage['shakai-drill-v1']).items[q], qid);
    if (r.s !== 4 || r.box !== 4 || r.w !== 0) throw new Error('正解にしたあとの記録 ' + JSON.stringify(r));
    await p.click('.quit'); await p.click('#home');
    // 実力テスト：最後の問題を選んですぐ提出しても、二重に採点されないこと
    await p.click('[data-mode="x:exam"]'); await p.click('[data-c=mini]');
    for (let i = 0; i < 14; i++) { await p.click('.choice[data-k="0"]'); await p.waitForTimeout(250); }
    await p.click('.choice[data-k="0"]'); await p.click('#submit');
    await p.waitForTimeout(500);
    if (!(await p.$('.field-scores'))) throw new Error('採点画面が消えた');
    const n = await p.evaluate(() => JSON.parse(localStorage['shakai-drill-v1']).ext.exam.history.length);
    if (n !== 1) throw new Error('実力テストの記録が ' + n + '件');
    await p.click('#back'); await p.click('#home');
    // ぜんぶ見つけよう：すぐに答えを見たときは、解いた数がふえないこと
    const d0 = await p.evaluate(() => Object.values(JSON.parse(localStorage['shakai-drill-v1']).days).reduce((a, b) => a + b, 0));
    await p.click('[data-mode="x:map"]'); await p.click('[data-ch=capdiff]'); await p.click('#giveup');
    const d1 = await p.evaluate(() => Object.values(JSON.parse(localStorage['shakai-drill-v1']).days).reduce((a, b) => a + b, 0));
    if (d1 !== d0) throw new Error('答えを見ただけで解いた数がふえた');
    await p.click('#back'); await p.click('#home');
  });
  await step('相棒モンスター', async () => {
    await p.click('#btn-home');
    await p.evaluate(() => { const S = JSON.parse(localStorage['shakai-drill-v1']); delete S.ext.monster; localStorage['shakai-drill-v1'] = JSON.stringify(S); });
    await p.goto(URL);
    if (!(await p.$('#mon-card'))) throw new Error('ホームに相棒カードがない');
    // 10問正解でXP100（Lv1→Lv4）。コインは少なくとも 50 + 正解2×10 + レベルアップ10×3 = 100
    await p.click('[data-mode=quiz]'); await p.click('[data-n="10"]'); await p.click('#start');
    for (let i = 0; i < 10; i++) {
      await p.evaluate(() => { const ov = document.querySelector('.mon-overlay'); if (ov) ov.remove(); });
      // 同じ問題文の問題もあるので、選択肢の中に答えがあるものを選ぶ
      const k = await p.evaluate(() => {
        const q = document.querySelector('.qt').textContent;
        const btns = [...document.querySelectorAll('.choice')];
        const its = window.SHAKAI.UNITS.flatMap(u => u.items).filter(x => x.q === q);
        for (const it of its) { const j = btns.findIndex(b => b.textContent.slice(1) === it.a); if (j >= 0) return j; }
        return -1;
      });
      if (k < 0) throw new Error('正解の選択肢が見つからない');
      await p.click(`.choice[data-k="${k}"]`); await p.click('#next');
    }
    await p.waitForTimeout(700);
    // 土日はXPが2倍になる
    const wk = await p.evaluate(() => [0, 6].includes(new Date().getDay()));
    const wantXp = wk ? 200 : 100;
    const wantLv = await p.evaluate(x => window.SHAKAI_MONSTER.levelInfo(x).level, wantXp);
    const lv = await p.evaluate(() => window.SHAKAI_MONSTER.levelInfo(JSON.parse(localStorage['shakai-drill-v1']).ext.monster.xp).level);
    if (lv !== wantLv) throw new Error('レベルが ' + lv + '（期待 ' + wantLv + '）');
    await p.evaluate(() => { const ov = document.querySelector('.mon-overlay'); if (ov) ov.click(); });
    const m = await p.evaluate(() => JSON.parse(localStorage['shakai-drill-v1']).ext.monster);
    // 目標達成やバッジのコインが加わることもあるので、最低額だけを確かめる
    if (m.xp !== wantXp || m.coins < 50 + 20 + 10 * (wantLv - 1)) throw new Error('XP・コインの計算 ' + JSON.stringify({ xp: m.xp, coins: m.coins }));
    await p.evaluate(() => { const S = JSON.parse(localStorage['shakai-drill-v1']); S.ext.monster.coins = 500; localStorage['shakai-drill-v1'] = JSON.stringify(S); });
    await p.goto(URL); await p.click('#mon-card');
    await p.click('[data-food=onigiri]');
    await p.click('[data-tab=wear]'); await p.click('[data-wear=bell]');
    await p.click('[data-tab=room]'); await p.click('[data-room=kofun]');
    await p.click('[data-tab=book]');
    const m2 = await p.evaluate(() => JSON.parse(localStorage['shakai-drill-v1']).ext.monster);
    if (m2.wear.neck !== 'bell' || m2.room !== 'kofun' || m2.coins < 500 - 20 - 50 - 100 || m2.coins > 500 - 20 - 50 - 100 + 60) throw new Error('ショップ ' + JSON.stringify(m2));
    // 出会って7日目のあいさつ（夜はねむっているので昼間だけ確かめる）
    const hour = await p.evaluate(() => new Date().getHours());
    if (hour >= 6 && hour < 22) {
      await p.evaluate(() => {
        const S = JSON.parse(localStorage['shakai-drill-v1']); const d = new Date(); d.setDate(d.getDate() - 6);
        S.ext.monster.born = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        delete S.ext.monster.trip; localStorage['shakai-drill-v1'] = JSON.stringify(S);
      });
      await p.goto(URL);
      if (!(await p.textContent('#mon-card')).includes('出会って7日目')) throw new Error('記念日のあいさつが出ない');
    }
    // 今日のミッションとおみやげ
    const ms = await p.evaluate(() => JSON.parse(localStorage['shakai-drill-v1']).ext.monster.mission);
    if (!ms || ms.ids.length !== 3 || ms.prog === undefined) throw new Error('今日のミッションがない ' + JSON.stringify(ms));
    await p.evaluate(() => { const S = JSON.parse(localStorage['shakai-drill-v1']); S.ext.monster.trip = { date: '2026-01-01', pref: '青森県' }; localStorage['shakai-drill-v1'] = JSON.stringify(S); });
    await p.goto(URL);
    if (!(await p.textContent('#mon-card')).includes('おみやげ')) throw new Error('おみやげの知らせがない');
    await p.click('#mon-card');
    if (!(await p.textContent('.mon-gift')).includes('りんご')) throw new Error('おみやげを受け取れない');
    await p.click('[data-tab=book]');
    if (!(await p.textContent('.mon-souv')).includes('りんご')) throw new Error('おみやげ帳にのらない');
    // 呼吸のアニメーションで動き続けているので、タップは直接送る
    await p.$eval('.mon-tap', g => g.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await p.click('#home');
  });
  await step('授業用プリント', async () => {
    await p.click('#btn-prints');
    const n = await p.$$eval('.pr-row', x => x.length);
    if (n !== 21) throw new Error('授業プリントの単元数 ' + n);
    const href = await p.$eval('.pr-dl', a => decodeURI(a.getAttribute('href')));
    if (!href.startsWith('print/授業プリント/第01回_')) throw new Error('PDFのリンク ' + href);
    await p.click('[data-m="90"]');
    await p.click('.pr-view[data-u=h3]');
    const pages = await p.$$eval('.lp-page', x => x.length);
    if (pages < 5) throw new Error('プレビューのページ数 ' + pages);
    if (!(await p.textContent('.lp-cover')).includes('90分')) throw new Error('授業時間が反映されない');
    await p.click('#back');
    // まとめテストとテストの種類
    await p.click('.pr-tabs [data-tab=test]'); await p.click('#ver [data-v=B]');
    await p.click('.pr-test[data-t=all]');
    const qs = await p.$$eval('.lp-q', x => x.length);
    if (qs !== 50) throw new Error('総合テストの問題数 ' + qs);
    if (!(await p.textContent('.lp-kind')).includes('（B）')) throw new Error('テストの種類が表示されない');
    await p.click('#back');
    await p.click('.pr-tabs [data-tab=work]'); await p.click('.pr-work[data-w=pref]');
    if (await p.$$eval('.wk-map rect', x => x.length) < 47) throw new Error('白地図ワークの地図がない');
    await p.click('#back');
    // 授業で映す：4択で3問進めて、記録に残らないこと
    const before = await p.evaluate(() => Object.keys(JSON.parse(localStorage['shakai-drill-v1']).items).length);
    await p.click('.pr-tabs [data-tab=class]'); await p.click('#cl-kind [data-v=choice]'); await p.click('.cl-unit[data-u=h3]');
    if (await p.$$eval('.cl-c', x => x.length) !== 4) throw new Error('授業で映す：選択肢が4つない');
    for (let i = 0; i < 3; i++) { await p.click('#cl-next'); if (!(await p.$('.cl-c.ok'))) throw new Error('正解が表示されない'); await p.click('#cl-next'); }
    const after = await p.evaluate(() => Object.keys(JSON.parse(localStorage['shakai-drill-v1']).items).length);
    if (after !== before) throw new Error('授業で映すで学習記録がふえた');
    await p.click('#cl-close');
    for (const d of ['map', 'cap', 'sym', 'climate', 'nengo']) {
      await p.click(`.cl-deck[data-d=${d}]`);
      if (d !== 'nengo' && !(await p.$('.cl-fig'))) throw new Error('授業で映す：資料の図がない ' + d);
      if (await p.$$eval('.cl-c', x => x.length) !== 4) throw new Error('授業で映す：資料の選択肢が4つない ' + d);
      await p.click('#cl-next'); if (!(await p.$('.cl-c.ok'))) throw new Error('授業で映す：資料の正解が出ない ' + d);
      await p.click('#cl-close');
    }
    await p.click('#cl-kind [data-v=flash]');
    await p.click('.pr-tabs [data-tab=test]');
    await p.click('.pr-tabs [data-tab=lesson]'); await p.click('#ver [data-v=A]');
    await p.click('#home');
  });
  await step('旧形式の記録の移行', async () => {
    await p.evaluate(() => localStorage['shakai-drill-v1'] = JSON.stringify({ v: 1, items: { 'g1-01': { c: 2, w: 1, s: 2 } }, days: {}, lastDay: null, streak: 0, sort: { played: 0, perfect: 0 }, pref: { units: ['g1'], count: 10 } }));
    await p.goto(URL);
    const r = await p.evaluate(() => JSON.parse(localStorage['shakai-drill-v1']).items['g1-01']);
    if (r.box !== 2 || !r.due) throw new Error(JSON.stringify(r));
  });

  await browser.close();
  if (errs.length) { console.error('✗ ' + errs.join('\n✗ ')); process.exit(1); }
  console.log('すべての画面テストに合格しました');
})();
