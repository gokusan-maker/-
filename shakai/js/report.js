/* =========================================================================
 * 学習レポート（保護者・先生向け）
 * そのユーザーの学習のようすを A4 1枚にまとめて、印刷・PDF保存できるようにする。
 *   ・合計（解いた数・正答率・覚えた問題・学習日数・連続日数）
 *   ・単元ごとの正答率と覚えた割合
 *   ・実力テストの成績の推移
 *   ・よくまちがえる問題（答えつき）
 * 記録画面の「学習レポートを印刷」から開く。授業用プリントと同じ見た目（A4）で作る。
 * ========================================================================= */
(function () {
  'use strict';

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /**
   * @param S      学習記録（App.state）
   * @param SH     window.SHAKAI
   * @param o      { name: ユーザー名, today: 'YYYY-MM-DD', isMastered(id), isWeak(id) }
   */
  function build(S, SH, o) {
    const all = SH.UNITS.flatMap(u => u.items);
    const rec = id => S.items[id];
    const solved = Object.values(S.days || {}).reduce((a, b) => a + b, 0);
    const c = all.reduce((n, it) => n + ((rec(it.id) || {}).c || 0), 0);
    const w = all.reduce((n, it) => n + ((rec(it.id) || {}).w || 0), 0);
    const mastered = all.filter(it => o.isMastered(it.id)).length;
    const studyDays = Object.keys(S.days || {}).length;
    const exams = ((S.ext || {}).exam || {}).history || [];
    const weakAll = all.filter(it => o.isWeak(it.id)).sort((a, b) => (rec(b.id).w - rec(a.id).w));
    // 右の列の残りの高さ（約140mm）に収まる分だけのせる。1行は全角およそ24字・約4.3mm
    const weak = [];
    let usedMm = 0;
    for (const it of weakAll) {
      const h = Math.ceil(it.q.length / 24) * 4.3 + Math.ceil(it.a.length / 24) * 4.3 + 2;
      if (usedMm + h > 140 || weak.length >= 14) break;
      weak.push(it); usedMm += h;
    }
    const pct = (a, b) => b ? Math.round(a / b * 100) : null;
    const bar = (v, color) => `<span class="rp-bar"><i style="width:${v || 0}%;background:${color}"></i></span>`;
    const FC = { geo: '#2f9e6e', his: '#d9622b', civ: '#3a6fd8' };

    const unitRows = SH.UNITS.map(u => {
      const rs = u.items.map(it => rec(it.id)).filter(Boolean);
      const uc = rs.reduce((n, r) => n + r.c, 0), uw = rs.reduce((n, r) => n + r.w, 0);
      const m = u.items.filter(it => o.isMastered(it.id)).length;
      const acc = pct(uc, uc + uw), mp = pct(m, u.items.length);
      return `<tr><td><i class="rp-dot" style="background:${FC[u.field]}"></i>${esc(u.name)}</td>
        <td class="n">${rs.length ? `${rs.length}/${u.items.length}` : '–'}</td>
        <td class="n">${acc === null ? '–' : acc + '%'}</td>
        <td>${bar(mp, FC[u.field])}<span class="rp-p">${m}/${u.items.length}</span></td></tr>`;
    }).join('');

    const examHtml = exams.length ? `<div class="rp-exams">${exams.slice(-8).map(x => `
        <div class="rp-ex"><b>${x.score}</b><span class="rp-exbar"><i style="height:${x.score}%"></i></span><small>${x.date.slice(5).replace('-', '/')}</small></div>`).join('')}</div>`
      : '<p class="rp-none">まだ実力テストを受けていません。</p>';

    const html = `
      <section class="lp-page rp">
        <header class="lp-head">
          <div class="lp-ttl"><span class="lp-field geo">記録</span><h1>学習レポート</h1><span class="lp-kind">社会暗記ドリル</span></div>
          <div class="lp-boxes"><span>${esc(o.today.replace(/-/g, '/'))} 時点</span><span>名前：<b>${esc(o.name)}</b></span></div>
        </header>
        <div class="rp-cards">
          <div><span>解いた問題（のべ）</span><b>${solved}<small>問</small></b></div>
          <div><span>正答率</span><b>${c + w ? Math.round(c / (c + w) * 100) : '–'}<small>${c + w ? '%' : ''}</small></b></div>
          <div><span>覚えた問題</span><b>${mastered}<small>/${all.length}</small></b></div>
          <div><span>学習した日数</span><b>${studyDays}<small>日</small></b></div>
          <div><span>いちばん長い連続</span><b>${S.bestStreak || S.streak || 0}<small>日</small></b></div>
        </div>
        <div class="rp-grid">
          <div>
            <h2 class="lp-h2">単元ごとのようす</h2>
            <table class="rp-units"><thead><tr><th>単元</th><th>とりくんだ</th><th>正答率</th><th>覚えた</th></tr></thead><tbody>${unitRows}</tbody></table>
          </div>
          <div>
            <h2 class="lp-h2">実力テストの成績</h2>${examHtml}
            <h2 class="lp-h2">よくまちがえる問題</h2>
            ${weak.length ? `<ol class="rp-weak">${weak.map(it => `<li>${esc(it.q)}<b>→ ${esc(it.a)}</b></li>`).join('')}</ol>${weakAll.length > weak.length ? `<p class="rp-none">ほか${weakAll.length - weak.length}問（アプリの「苦手復習」で確認できます）</p>` : ''}` : '<p class="rp-none">まちがえたままの問題はありません。</p>'}
          </div>
        </div>
        <p class="rp-note">「覚えた」は同じ問題に2回続けて正解したもの。正答率はこれまでのすべての解答から計算しています。</p>
      </section>`;
    return { title: '学習レポート', summary: `${o.name}・${o.today.replace(/-/g, '/')}時点`, html };
  }

  const CSS = `
  .rp .lp-h2 { margin-top: 3mm; }
  .rp-cards { display: grid; grid-template-columns: repeat(5, 1fr); gap: 2.5mm; margin: 2mm 0 3mm; }
  .rp-cards div { border: 1.3px solid #111; border-radius: 5px; padding: 2mm; text-align: center; }
  .rp-cards span { display: block; font-size: 8pt; color: #555; }
  .rp-cards b { font-size: 17pt; } .rp-cards small { font-size: 8.5pt; color: #555; margin-left: 1px; }
  .rp-grid { display: grid; grid-template-columns: 1.25fr 1fr; gap: 6mm; }
  .rp-units { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
  .rp-units th { font-size: 7.5pt; color: #555; text-align: left; border-bottom: 1.2px solid #111; padding: 1mm; }
  .rp-units td { border-bottom: 1px dotted #aaa; padding: 1.15mm 1mm; white-space: nowrap; }
  .rp-units td.n { text-align: right; }
  .rp-dot { display: inline-block; width: 2.4mm; height: 2.4mm; border-radius: 50%; margin-right: 1.2mm; }
  .rp-bar { display: inline-block; width: 16mm; height: 2.4mm; background: #eee; border-radius: 2mm; overflow: hidden; vertical-align: middle; }
  .rp-bar i { display: block; height: 100%; }
  .rp-p { font-size: 7.5pt; color: #555; margin-left: 1.5mm; }
  .rp-exams { display: flex; gap: 2mm; align-items: flex-end; height: 32mm; border-bottom: 1.2px solid #111; padding-bottom: 1mm; }
  .rp-ex { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; font-size: 8pt; }
  .rp-exbar { display: flex; align-items: flex-end; width: 60%; height: 20mm; }
  .rp-exbar i { display: block; width: 100%; background: #3a6fd8; border-radius: 1mm 1mm 0 0; }
  .rp-ex small { font-size: 7pt; color: #555; }
  .rp-weak { margin: 0; padding-left: 5mm; font-size: 8.5pt; }
  .rp-weak li { padding: .8mm 0; border-bottom: 1px dotted #bbb; }
  .rp-weak b { display: block; color: #c0392b; }
  .rp-none { font-size: 9pt; color: #555; }
  .rp-note { margin-top: 4mm; font-size: 7.5pt; color: #666; }
  `;

  window.SHAKAI_REPORT = { build, CSS };
})();
