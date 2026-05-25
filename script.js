/**
 * NeonRoulette - Cyberpunk Decision System
 * script.js (Production Implementation)
 */

document.addEventListener('DOMContentLoaded', () => {
  console.log("⚡ NeonRoulette Cyberpunk System Initiated v1.0");

  // ==========================================================================
  // 1. 変数定義 & 状態管理
  // ==========================================================================
  const STORAGE_KEY = 'NeonRoulette_Options';
  let options = [];
  let isSpinning = false;
  let currentRotation = 0; // ルーレットの累積回転角度
  
  // 配色スキーム (シアン、マゼンタ、パープル、イエローの循環)
  const colorSchemes = [
    { fill: 'rgba(0, 242, 254, 0.18)', stroke: '#00f2fe', glow: 'url(#glow-cyan)', hex: '#00f2fe' },
    { fill: 'rgba(255, 0, 127, 0.18)', stroke: '#ff007f', glow: 'url(#glow-magenta)', hex: '#ff007f' },
    { fill: 'rgba(176, 0, 255, 0.18)', stroke: '#b000ff', glow: 'url(#glow-purple)', hex: '#b000ff' },
    { fill: 'rgba(255, 234, 0, 0.18)', stroke: '#ffea00', glow: 'url(#glow-yellow)', hex: '#ffea00' }
  ];

  // DOM Elements
  const optionForm = document.getElementById('option-form');
  const optionNameInput = document.getElementById('option-name');
  const optionWeightInput = document.getElementById('option-weight');
  const optionList = document.getElementById('option-list');
  const slotCountEl = document.getElementById('slot-count');
  
  const btnSpin = document.getElementById('btn-spin');
  const btnClearAll = document.getElementById('btn-clear-all');
  const rouletteWheel = document.getElementById('roulette-wheel');
  const wheelSvg = document.getElementById('wheel-svg');
  
  // モーダル
  const resultModal = document.getElementById('result-modal');
  const modalClose = document.getElementById('modal-close');
  const btnModalClose = document.getElementById('btn-modal-close');
  const modalResultText = document.getElementById('modal-result-text');
  const modalMetaText = document.querySelector('.modal-result-meta');

  // ==========================================================================
  // 2. LocalStorage 連携（エラーフォールバック保護付き）
  // ==========================================================================
  function saveToLocalStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(options));
    } catch (e) {
      console.warn("⚠️ LocalStorage write failed. Falling back to memory-only storage mode.", e);
    }
  }

  function loadFromLocalStorage() {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (data) {
        options = JSON.parse(data);
      } else {
        // 初回起動時のプレミアムな初期データ
        options = [
          { id: 1, name: 'A賞：プレミアム黒毛和牛', weight: 3 },
          { id: 2, name: 'B賞：極上まぐろ寿司', weight: 2 },
          { id: 3, name: 'C賞：激辛デスソースうどん', weight: 1 }
        ];
        saveToLocalStorage();
      }
    } catch (e) {
      console.warn("⚠️ LocalStorage read failed. Fallback: standard templates initialized in memory.", e);
      options = [
        { id: 1, name: 'A賞：プレミアム黒毛和牛', weight: 3 },
        { id: 2, name: 'B賞：極上まぐろ寿司', weight: 2 },
        { id: 3, name: 'C賞：激辛デスソースうどん', weight: 1 }
      ];
    }
  }

  // ==========================================================================
  // 3. リアルタイムSVG円グラフ描画ロジック（三角関数）
  // ==========================================================================
  function renderUI() {
    // リストのクリア
    optionList.innerHTML = '';
    
    // スロット数のカウント更新
    slotCountEl.textContent = options.length;
    
    // SPINボタンの制御 (データが空なら無効化)
    if (options.length === 0) {
      btnSpin.disabled = true;
      btnSpin.style.opacity = '0.5';
      btnSpin.style.cursor = 'not-allowed';
    } else {
      btnSpin.disabled = false;
      btnSpin.style.opacity = '1';
      btnSpin.style.cursor = 'pointer';
    }

    options.forEach((opt, idx) => {
      const colorScheme = colorSchemes[idx % colorSchemes.length];
      
      const li = document.createElement('li');
      li.className = 'option-item';
      li.setAttribute('data-id', opt.id);
      
      li.innerHTML = `
        <div class="item-info">
          <span class="item-color-indicator" style="background-color: ${colorScheme.hex}; box-shadow: 0 0 8px ${colorScheme.hex};"></span>
          <span class="item-name">${escapeHTML(opt.name)}</span>
          <span class="item-weight">重み: ${opt.weight}</span>
        </div>
        <button class="btn-delete" title="削除">×</button>
      `;
      
      // 削除イベントのバインド
      li.querySelector('.btn-delete').addEventListener('click', () => {
        if (isSpinning) return;
        deleteOption(opt.id);
      });
      
      optionList.appendChild(li);
    });

    renderRoulette();
  }

  function renderRoulette() {
    // <defs> (フィルター定義) を残し、既存の path, line, text をクリア
    const defs = wheelSvg.querySelector('defs');
    wheelSvg.innerHTML = '';
    if (defs) {
      wheelSvg.appendChild(defs);
    }

    const totalWeight = options.reduce((sum, opt) => sum + opt.weight, 0);
    
    // 選択肢がない場合、漆黒のプレースホルダー円を描画
    if (options.length === 0) {
      const emptyCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      emptyCircle.setAttribute('cx', '100');
      emptyCircle.setAttribute('cy', '100');
      emptyCircle.setAttribute('r', '92');
      emptyCircle.setAttribute('fill', 'rgba(255, 255, 255, 0.02)');
      emptyCircle.setAttribute('stroke', 'rgba(255, 255, 255, 0.1)');
      emptyCircle.setAttribute('stroke-width', '1.5');
      emptyCircle.setAttribute('stroke-dasharray', '5,5');
      
      const emptyText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      emptyText.setAttribute('x', '100');
      emptyText.setAttribute('y', '100');
      emptyText.setAttribute('fill', '#4d5c70');
      emptyText.setAttribute('font-family', "'Orbitron', sans-serif");
      emptyText.setAttribute('font-size', '8');
      emptyText.setAttribute('text-anchor', 'middle');
      emptyText.setAttribute('dominant-baseline', 'middle');
      emptyText.textContent = "SYSTEM OFFLINE";
      
      wheelSvg.appendChild(emptyCircle);
      wheelSvg.appendChild(emptyText);
      return;
    }

    let startAngle = 0;
    const cx = 100;
    const cy = 100;
    const r = 92; // 発光効果がはみ出さないように外周よりやや内側に描画

    options.forEach((opt, idx) => {
      const angleDiff = (opt.weight / totalWeight) * 360;
      const endAngle = startAngle + angleDiff;
      const colorScheme = colorSchemes[idx % colorSchemes.length];

      // 1. 扇形（path）の描画
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      let d;

      if (options.length === 1) {
        // 単一選択肢の場合は円そのものを描く
        d = `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 99.99 8`;
      } else {
        // 通常の扇形計算
        const rad1 = (startAngle - 90) * Math.PI / 180; // 0度が時計の12時（真上）から始まるように90度引く
        const rad2 = (endAngle - 90) * Math.PI / 180;

        const x1 = cx + r * Math.cos(rad1);
        const y1 = cy + r * Math.sin(rad1);
        const x2 = cx + r * Math.cos(rad2);
        const y2 = cy + r * Math.sin(rad2);

        const largeArcFlag = angleDiff > 180 ? 1 : 0;
        d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArcFlag} 1 ${x2} ${y2} Z`;
      }

      path.setAttribute('d', d);
      path.setAttribute('fill', colorScheme.fill);
      path.setAttribute('stroke', colorScheme.stroke);
      path.setAttribute('stroke-width', '1.5');
      path.setAttribute('filter', colorScheme.glow);
      wheelSvg.appendChild(path);

      // 2. セクター境界の仕切り線の描画 (単一選択肢でない場合のみ)
      if (options.length > 1) {
        const radBorder = (startAngle - 90) * Math.PI / 180;
        const bx = cx + r * Math.cos(radBorder);
        const by = cy + r * Math.sin(radBorder);

        const borderLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        borderLine.setAttribute('x1', cx.toString());
        borderLine.setAttribute('y1', cy.toString());
        borderLine.setAttribute('x2', bx.toString());
        borderLine.setAttribute('y2', by.toString());
        borderLine.setAttribute('stroke', '#030308');
        borderLine.setAttribute('stroke-width', '2');
        wheelSvg.appendChild(borderLine);
      }

      // 3. テキストラベルの描画
      const midAngle = startAngle + angleDiff / 2;
      const radText = (midAngle - 90) * Math.PI / 180;
      
      // 中心から半径の60%の位置にテキストを配する
      const rText = r * 0.58; 
      const tx = cx + rText * Math.cos(radText);
      const ty = cy + rText * Math.sin(radText);

      const textElement = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      textElement.setAttribute('x', tx.toString());
      textElement.setAttribute('y', ty.toString());
      textElement.setAttribute('fill', '#ffffff');
      textElement.setAttribute('font-family', "'Orbitron', sans-serif");
      textElement.setAttribute('font-size', options.length > 8 ? '6' : '7.5');
      textElement.setAttribute('font-weight', '700');
      textElement.setAttribute('text-anchor', 'middle');
      textElement.setAttribute('dominant-baseline', 'middle');

      // 視覚的な読みやすさを確保するため、左半分（逆立ちする領域）は180度反転させる
      let textRotation = midAngle;
      if (midAngle > 90 && midAngle < 270) {
        textRotation = midAngle + 180;
      }
      
      textElement.setAttribute('transform', `rotate(${textRotation} ${tx} ${ty})`);
      
      // 文字数制限
      let textToShow = opt.name;
      if (textToShow.length > 8) textToShow = textToShow.substring(0, 7) + '..';
      textElement.textContent = textToShow;
      
      wheelSvg.appendChild(textElement);

      startAngle = endAngle;
    });
  }

  // HTMLエスケープ（セキュリティ保護）
  function escapeHTML(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ==========================================================================
  // 4. データ操作関数 (追加・削除・パージ)
  // ==========================================================================
  function deleteOption(id) {
    options = options.filter(opt => opt.id !== id);
    saveToLocalStorage();
    renderUI();
  }

  // エントリー追加処理
  optionForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (isSpinning) return;

    const name = optionNameInput.value.trim();
    const weight = parseInt(optionWeightInput.value, 10);

    if (!name || isNaN(weight) || weight < 1 || weight > 100) return;

    // 最大スロット数12の保護
    if (options.length >= 12) {
      alert("⚠️ システム保護：最大スロット数（12項目）に達しました。");
      return;
    }

    const newOption = {
      id: Date.now(),
      name: name,
      weight: weight
    };

    options.push(newOption);
    saveToLocalStorage();
    renderUI();

    // フォームリセット
    optionForm.reset();
    optionWeightInput.value = "1";
    optionNameInput.focus();
  });

  // 全データパージ
  btnClearAll.addEventListener('click', () => {
    if (isSpinning) return;
    if (confirm("⚠️ 警告: すべての登録データを物理パージします。よろしいですか？")) {
      options = [];
      saveToLocalStorage();
      renderUI();
    }
  });

  // ==========================================================================
  // 5. 重み付き確率抽選 & サイバー慣性回転ロジック
  // ==========================================================================
  btnSpin.addEventListener('click', () => {
    if (isSpinning || options.length === 0) return;

    isSpinning = true;
    
    // UIをスピン中にロック
    btnSpin.disabled = true;
    btnSpin.classList.add('active'); // CSSでボタンの発光を固定
    document.querySelectorAll('.btn-delete').forEach(btn => btn.style.display = 'none');
    optionForm.querySelectorAll('input, button').forEach(el => el.disabled = true);
    btnClearAll.disabled = true;

    // 1. 確率に基づき厳正な当選選出
    const totalWeight = options.reduce((sum, opt) => sum + opt.weight, 0);
    const rand = Math.random() * totalWeight;
    let accum = 0;
    let winner = options[0];
    let winnerIndex = 0;

    for (let i = 0; i < options.length; i++) {
      accum += options[i].weight;
      if (rand <= accum) {
        winner = options[i];
        winnerIndex = i;
        break;
      }
    }

    // 各セグメントの累積角度を計算し、当選項目の「中央角度」を特定する
    let startAngle = 0;
    let winnerMidAngle = 0;
    let winnerAngleDiff = 0;
    for (let i = 0; i < options.length; i++) {
      const angleDiff = (options[i].weight / totalWeight) * 360;
      if (i === winnerIndex) {
        winnerMidAngle = startAngle + angleDiff / 2;
        winnerAngleDiff = angleDiff;
        break;
      }
      startAngle += angleDiff;
    }

    // 2. 目標回転角の精密物理計算
    // 物理ポインターは「真上（12時の位置 ＝ 270度）」にある。
    // ルーレットの時計回り(回転角θ増加)によって、当選の中央角(winnerMidAngle)をポインター(270度)にぴったり重ねるため：
    // SVG描画は12時方向（-90度）を基準にしているため、実際の中央描画位置は winnerMidAngle - 90 度となります。
    // これをポインターのある真上（270度）に合わせるには:
    // (winnerMidAngle - 90) + θ ≡ 270 (mod 360)  =>  winnerMidAngle + θ ≡ 360 (mod 360)
    // したがって、θ ≡ 360 - winnerMidAngle (mod 360) となります。
    const targetStopAngle = (360 - winnerMidAngle + 360) % 360;

    // 最低6周以上回し、前回の回転からスムーズに累積加算することで、毎回時計回りにぐるぐると勢いよく回転させる
    const minSpins = 6;
    const baseRotation = Math.ceil(currentRotation / 360) * 360;
    currentRotation = baseRotation + (360 * minSpins) + targetStopAngle;

    // 3. CSS Transitionによる回転実行
    rouletteWheel.style.transform = `rotate(${currentRotation}deg)`;

    // 4. 回転終了(transitionend)の監視と結果発表
    const handleTransitionEnd = () => {
      rouletteWheel.removeEventListener('transitionend', handleTransitionEnd);

      // ド派手なネオンパーティクルを炸裂させる
      triggerParticles();

      // 当選確率の算出
      const probability = ((winner.weight / totalWeight) * 100).toFixed(1);

      // モーダルに結果を流し込む
      modalResultText.textContent = winner.name;
      modalMetaText.textContent = `WEIGHT: ${winner.weight} (PROBABILITY: ${probability}%)`;
      
      // モーダル表示
      resultModal.classList.add('active');

      // UIのロックを解除
      isSpinning = false;
      btnSpin.disabled = false;
      btnSpin.classList.remove('active');
      document.querySelectorAll('.btn-delete').forEach(btn => btn.style.display = 'block');
      optionForm.querySelectorAll('input, button').forEach(el => el.disabled = false);
      btnClearAll.disabled = false;
    };

    rouletteWheel.addEventListener('transitionend', handleTransitionEnd);
  });

  // モーダルクローズ処理
  function hideModal() {
    resultModal.classList.remove('active');
  }

  if (modalClose) modalClose.addEventListener('click', hideModal);
  if (btnModalClose) btnModalClose.addEventListener('click', hideModal);
  
  // モーダル外クリックで閉じる
  resultModal.addEventListener('click', (e) => {
    if (e.target === resultModal) hideModal();
  });

  // ==========================================================================
  // 6. ネオン粒子炸裂 (Canvas Particle Physics) エフェクト
  // ==========================================================================
  const canvas = document.getElementById('particle-canvas');
  const ctx = canvas.getContext('2d');
  let particles = [];

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // 物理パーティクルクラス
  class Particle {
    constructor(x, y, color) {
      this.x = x;
      this.y = y;
      this.size = Math.random() * 3 + 2.5;
      
      // ドーム状に広がる爆発速度ベクトル
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 8 + 6;
      this.speedX = Math.cos(angle) * speed;
      this.speedY = Math.sin(angle) * speed - 3; // 上方に弾けやすくバイアスをかける
      
      this.color = color;
      this.alpha = 1;
      this.decay = Math.random() * 0.015 + 0.012; // パーティクル生存時間
      this.gravity = 0.16; // 重力加速度
    }

    update() {
      this.x += this.speedX;
      this.y += this.speedY;
      this.speedY += this.gravity;
      this.alpha -= this.decay;
    }

    draw() {
      ctx.save();
      ctx.globalAlpha = this.alpha;
      ctx.fillStyle = this.color;
      
      // 発光（ネオングロー）効果
      ctx.shadowBlur = 12;
      ctx.shadowColor = this.color;
      
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // パーティクル発生トリガー
  function triggerParticles() {
    const pointerRect = document.querySelector('.roulette-pointer').getBoundingClientRect();
    
    // ポインター先端（当選位置）の画面絶対座標を算出
    const startX = pointerRect.left + pointerRect.width / 2 + window.scrollX;
    const startY = pointerRect.bottom + window.scrollY;

    const colors = ['#00f2fe', '#ff007f', '#b000ff', '#ffea00'];
    
    // 80粒子のネオン花火を生成
    for (let i = 0; i < 90; i++) {
      const color = colors[Math.floor(Math.random() * colors.length)];
      particles.push(new Particle(startX, startY, color));
    }
  }

  // 物理演算アニメーションループ
  function animateParticles() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // 生きているパーティクルのみをフィルタリング
    particles = particles.filter(p => p.alpha > 0);
    
    particles.forEach(p => {
      p.update();
      p.draw();
    });
    
    requestAnimationFrame(animateParticles);
  }
  
  // アニメーションループ起動
  requestAnimationFrame(animateParticles);

  // ==========================================================================
  // 7. アプリ起動処理
  // ==========================================================================
  loadFromLocalStorage();
  renderUI();
});
