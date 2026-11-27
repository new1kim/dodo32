/* DSR계산기Calc - 계산 관련 로직 (DSR, DTI, 신DTI, 원리금, 원금균등, 만기일시 등) */

function 원리금균등_계산대출(amt, rate, term) {
  if (term > 0 && rate > 0 && amt > 0) {
    const mRate = rate / 12;
    const mPay = amt * mRate / (1 - Math.pow(1 + mRate, -term));
    const mInt = amt * mRate;
    return { 월상환금액: mPay, 첫달원금: mPay - mInt, 첫달이자: mInt };
  }
  return { 월상환금액: 0, 첫달원금: 0, 첫달이자: 0 };
}

function 원금균등_월부담액(amt, rate, term) {
  if (rate > 0 && term > 0 && amt > 0) {
    const mRate = rate / 12;
    const p = Math.round(amt / term);
    const i = Math.round(amt * mRate);
    return { 월상환금액: p + i, 첫달원금: p, 첫달이자: i };
  }
  return { 월상환금액: 0, 첫달원금: 0, 첫달이자: 0 };
}

function 원금균등_연간계산(amt, rate, term) {
  if (rate > 0 && term > 0 && amt > 0) {
    const mRate = rate / 12;
    const p = amt / term;
    const i = amt * mRate;
    const annualInt = ((i + (p * mRate)) / 2) * 12;
    const annualP = p * 12;
    return { 대출합계: annualInt + annualP };
  }
  return { 대출합계: 0 };
}

function formatKoreanAmount(amount) {
  if (amount <= 0 || isNaN(amount) || !isFinite(amount)) return "-";
  const uk = Math.floor(amount / 100000000);
  const man = Math.floor((amount % 100000000) / 10000);
  
  let result = "";
  if (uk > 0) result += uk + "억 ";
  if (man > 0) result += man.toLocaleString() + "만";    
  else if (uk > 0) result += "원";
  
  return result.trim() || "0원";
}

function parseKoreanAmountText(text) {
  if (!text) return 0;
  let totalAmount = 0;
  const ukMatch = text.match(/([\d,]+)억/);
  const manMatch = text.match(/([\d,]+)만/);

  if (ukMatch) {
    totalAmount += parseInt(ukMatch[1].replace(/,/g, ''), 10) * 100000000;
  }
  if (manMatch) {
    totalAmount += parseInt(manMatch[1].replace(/,/g, ''), 10) * 10000;
  }
  if (!ukMatch && !manMatch) {
    const plain = String(text).replace(/[^\d]/g, '');
    if (plain) totalAmount = parseInt(plain, 10);
  }
  return Number.isFinite(totalAmount) ? totalAmount : 0;
}

/* -------------------- 거치기간 반영 공통 유틸 --------------------
   대출행(row)의 거치 체크/거치개월 입력값을 읽어, 실제 거치개월(graceTerm)과
   원금 상환이 시작되는 이후 개월수(postTerm)를 계산한다.
   기존에는 본건 스케줄(generateSchedule), 자동계산 메인 루프, DSR 최대한도 계산부
   3곳에 동일한 로직이 그대로 반복되어 있었음. */
function getGraceAdjustedTerm(row, term) {
  const graceCheckEl = row.querySelector('.mort-grace-check');
  const graceCheck = graceCheckEl ? graceCheckEl.checked : false;

  const graceTermEl = row.querySelector('.mort-grace-term');
  let graceTerm = parseInt(graceTermEl ? graceTermEl.value : 0) || 0;
  if (!graceCheck) graceTerm = 0;
  if (graceTerm >= term) graceTerm = term > 0 ? term - 1 : 0;

  let postTerm = term - graceTerm;
  if (postTerm <= 0) postTerm = 1;

  return { graceTerm, postTerm };
}

function getLtvMaxLimitByMarketPrice(marketPrice) {
  if (marketPrice <= 1500000000) {
    return 600000000; 
  } else if (marketPrice <= 2500000000) {
    return 400000000; 
  } else {
    return 200000000; 
  }
}

/* LTV 최대한도 금액(원 단위 숫자)을 계산한다. 시세가 입력되지 않았으면 null 반환.
   기존에는 updateLtvMaxAmount()와 자동계산() 내부(DSR 최대한도 산정용)에
   동일한 산식이 두 번 중복 작성되어 있었음. */
function calculateLtvMaxAmount() {
  const marketPriceInput = document.getElementById("ltvMarketPriceInput");
  const priceVal = marketPriceInput ? (parseFloat(marketPriceInput.value.replace(/,/g, '')) || 0) : 0;
  if (priceVal <= 0) return null;

  const selectedRadio = document.querySelector('input[name="ltv_rate"]:checked');
  const ltvRate = selectedRadio ? parseFloat(selectedRadio.value) || 0 : 70;

  const minorLeaseInput = document.getElementById("ltvMinorLeaseInput");
  const minorLeaseVal = minorLeaseInput ? (parseFloat(minorLeaseInput.value.replace(/,/g, '')) || 0) : 0;

  let maxLtvAmount = priceVal * (ltvRate / 100) - minorLeaseVal;
  const limitAmount = getLtvMaxLimitByMarketPrice(priceVal);
  if (maxLtvAmount > limitAmount) {
    maxLtvAmount = limitAmount;
  }
  return Math.max(0, maxLtvAmount);
}

function updateLtvMaxAmount() {
  const ltvOutput = document.getElementById("ltvMaxAmountOutput");
  if (!ltvOutput) return;

  const maxLtvAmount = calculateLtvMaxAmount();
  if (maxLtvAmount === null) {
    ltvOutput.value = "-";
    return;
  }

  ltvOutput.value = maxLtvAmount > 0 ? formatKoreanAmount(Math.round(maxLtvAmount)) : "0원";
}


function updateScheduleLoanInfo(amtText, rateText, termText, typeText) {
  const infoEl = document.getElementById("schedule-loan-info");
  if (!infoEl) return;
  if (!amtText) {
    infoEl.textContent = "";
    return;
  }
            // 대출정보 표시    대출금액 / 금리 / 기간
  // [2026-11-27 변경] 상환방식은 이 텍스트에서 뺐다(팝업 하단의 상환방식 버튼이 표시한다).
  infoEl.textContent = `${amtText} / ${rateText} / ${termText}`;
}

/* 상환 스케줄 표 한 행(<tr>)을 생성한다. 만기/원리금/원금 세 가지 방식 모두
   "월상환금액 = 원금 + 이자" 이므로 payAmount는 내부에서 계산한다.
   기존에는 세 방식의 반복문마다 동일한 <tr> 마크업이 그대로 복사되어 있었음. */
function buildScheduleRow(i, principal, interest, balance, term) {
  const payAmount = principal + interest;
  const dividerClass = (i % 12 === 0 && i !== term) ? "year-divider" : "";
  return `<tr class="${dividerClass}">
        <td style="text-align:center;">${i}</td>
        <td style="text-align:center;">${Math.round(payAmount).toLocaleString()}</td>
        <td style="text-align:center;">${Math.round(principal).toLocaleString()}</td>
        <td style="text-align:center;">${Math.round(interest).toLocaleString()}</td>
        <td style="text-align:center;">${Math.round(balance).toLocaleString()}</td>
      </tr>`;
}

/* 본건 행에서 스케줄 계산에 필요한 값을 읽는다.
   generateSchedule()에서만 쓰던 입력 해석을 별도 함수로 뺐다
   → 스케줄 본표와 비교 팝업이 같은 값으로 계산하게 한다(수식은 그대로). */
function readFirstRowScheduleInputs(row) {
  if (!row) return null;
  const rateInputVal = row.querySelector('.mort-rate')?.value || '';
  const amt = parseFloat((row.querySelector('.mort-amt')?.value || '').replace(/,/g, '')) || 0;
  const pureRate = parseFloat(rateInputVal) / 100 || 0;
  const term = parseInt(row.querySelector('.mort-term')?.value) || 0;
  const type = row.querySelector('.mort-type')?.value || '';
  const { graceTerm, postTerm } = getGraceAdjustedTerm(row, term);
  return { rateInputVal, amt, pureRate, term, type, graceTerm, postTerm };
}

/* 주어진 입력값으로 월별 상환 내역을 "배열"로 계산한다.
   만기 / 원리금 / 원금 세 방식 모두 월상환금액 = 원금 + 이자 이다.

   ⚠️ 이 함수의 수식은 generateSchedule()에 있던 것을 그대로 옮긴 것이다.
      CLAUDE.md 10-B(DSR/DTI 절대식)와 별개이지만, 스케줄 금액도 화면에 그대로
      노출되므로 임의로 바꾸지 않는다. */
function buildAmortizationRows({ amt, pureRate, term, type, graceTerm, postTerm }) {
  const rows = [];
  if (!(amt > 0) || !(term > 0)) return rows;

  let balance = amt;
  const mRate = pureRate / 12;

  if (type === "만기") {
    const mPay = balance * mRate;
    for (let i = 1; i <= term; i++) {
      let principal = 0;
      const interest = mPay;
      if (i === term) principal = balance;
      balance -= principal;
      rows.push({ i, principal, interest, balance });
    }
  } else if (type === "원리금") {
    const mPayPost = mRate > 0 ? amt * mRate / (1 - Math.pow(1 + mRate, -postTerm)) : amt / postTerm;
    for (let i = 1; i <= term; i++) {
      const interest = balance * mRate;
      let principal = 0;

      if (i > graceTerm) {
        principal = mPayPost - interest;
        if (i === term) {
          principal = balance;
        }
      }

      balance -= principal;
      if (balance < 0) balance = 0;
      rows.push({ i, principal, interest, balance });
    }
  } else if (type === "원금") {
    const fixedPrincipal = amt / postTerm;
    for (let i = 1; i <= term; i++) {
      const interest = balance * mRate;
      let principal = 0;

      if (i > graceTerm) {
        principal = fixedPrincipal;
        if (i === term) principal = balance;
      }

      balance -= principal;
      if (balance < 0) balance = 0;
      rows.push({ i, principal, interest, balance });
    }
  }

  return rows;
}

function generateSchedule() {
  const tbody = document.getElementById("schedule-tbody");
  if (!tbody) return;
  tbody.innerHTML = "";

  const firstRow = document.querySelector('#mortgage-inputs .mortgage-row');
  if (!firstRow) { updateScheduleLoanInfo(); return; }

  const typeLabelMap = { "만기": "만기일시", "원리금": "원리금균등", "원금": "원금균등" };
  const inputs = readFirstRowScheduleInputs(firstRow);
  const { rateInputVal, amt, pureRate, term, type, graceTerm, postTerm } = inputs;

  // 본건 구분이 "연간원리금"이면 금액·금리·기간이 없으므로 스케줄을 만들 수 없다.
  const firstCategory = firstRow.querySelector('.mort-loan-category')?.value || '';
  if (firstCategory === '연간원리금') {
    const annualEl = firstRow.querySelector('.mort-annual');
    const annualAmt = annualEl ? (parseFloat(annualEl.value.replace(/,/g, '')) || 0) : 0;
    tbody.innerHTML = `<tr><td colspan='5' style='text-align:center; padding:20px;'>연간원리금 직접입력 모드입니다.<br>연간 원리금 ${annualAmt > 0 ? formatKoreanAmount(annualAmt) : '(미입력)'} / 월 평균 ${annualAmt > 0 ? formatKoreanAmount(Math.round(annualAmt / 12)) : '-'}</td></tr>`;
    updateScheduleLoanInfo(
      annualAmt > 0 ? formatKoreanAmount(annualAmt) : '',
      '연간원리금',
      '직접입력',
      '월할계산'
    );
    syncScheduleTypeButtons(firstRow, type);
    return;
  }

  if (amt <= 0 || term <= 0 || pureRate <= 0) {
    tbody.innerHTML = "<tr><td colspan='5' style='text-align:center; padding:20px;'>본건 대출 정보(금액, 금리, 기간)를 정확히 입력해주세요.</td></tr>";
    updateScheduleLoanInfo();
    syncScheduleTypeButtons(firstRow, type);
    return;
  }

  updateScheduleLoanInfo(
    formatKoreanAmount(amt),
    `${rateInputVal}%`,
    `${term}개월`,
    typeLabelMap[type] || type
  );
  syncScheduleTypeButtons(firstRow, type);

  /* [2026-11-27 추가] 팝업의 상환방식 버튼이 "보기 방식"을 고르고 있으면 그 방식으로 그린다.
     고른 적이 없으면 본건 행의 실제 상환방식을 그대로 쓴다. */
  const viewType = getScheduleViewType(firstRow, type, '원리금');

  const rows = buildAmortizationRows({ amt, pureRate, term, type: viewType, graceTerm, postTerm });
  tbody.innerHTML = buildCondensedScheduleHtml(rows, term);
}

/* ── [2026-11-27 추가] 상환 스케줄표 "간추림" 표시 ──

   전체 회차를 다 나열하면 360행이 되어 읽기 어렵다.
   중요한 시점만 남겨 보여준다:
     · 1·2·3·6개월 (상환 초기 — 이자 비중이 가장 높은 구간)
     · 이후 1년(12)·2년(24)·3년(36)… 단위
     · 마지막 회차(만기 잔액 0 확인용)

   ⚠️ 계산은 그대로 전부 하고(buildAmortizationRows), "보여주는 행만" 골라낸다.
      합계·이자 계산에는 영향을 주지 않는다.

   건너뛴 구간에는 "… N개월 생략" 행을 넣어 전체 흐름을 오해하지 않게 한다. */
function buildCondensedScheduleHtml(rows, term) {
  if (!rows.length) return '';

  // 보여줄 회차(1-based) 모음
  const picks = new Set();
  [1, 2, 3, 6].forEach(m => { if (m <= rows.length) picks.add(m); });
  for (let m = 12; m <= rows.length; m += 12) picks.add(m);
  picks.add(rows.length);

  const shown = [...picks].sort((a, b) => a - b);

  /* [2026-11-27 재변경] "⋯ N개월 생략" 행은 첫 구간(1→2→3→6월)에서만 보여준다.
     이후 구간은 모두 1년 단위로 규칙적이라 매번 생략 행을 넣으면
     안내 문구만 반복되어 표가 길고 어수선해진다(실측 31번 반복).
     → 목록 맨 아래 안내문 한 줄로 충분하다. */
  let html = '';
  let prev = 0;
  const generalNoticeDone = shown.indexOf(6) !== -1;   // 6개월까지는 안내를 보여줄 구간

  shown.forEach((month) => {
    const skipped = month - prev - 1;
    if (skipped > 0 && month <= 6) {
      html += `<tr class="schedule-skip-row"><td colspan="5">⋯ ${skipped}개월 생략</td></tr>`;
    }
    const r = rows[month - 1];
    if (r) html += buildScheduleRow(r.i, r.principal, r.interest, r.balance, term);
    prev = month;
  });

  // 마지막에 “간추림” 안내 한 줄
  html += `<tr class="schedule-note-row"><td colspan="5">※ 1·2·3·6개월 후 1년 단위와 마지막 회차만 표시합니다.</td></tr>`;
  return html;
}

/* ── [2026-11-27 추가] 스케줄 보기 상환방식 (원리금균등 / 원금균등) ──
   본건 행의 실제 상환방식(.mort-type)은 건드리지 않고,
   "팝업에서 어떤 방식으로 볼지"만 따로 기억한다(화면 확인용). */
let __scheduleViewType = '';

/* 스케줄 계산에 쓸 수 있는 방식인지(만기일시는 비교 대상이 아니다) */
function isComparableScheduleType(type) {
  return type === '원리금' || type === '원금';
}

function getScheduleViewType(row, actualType, fallback = '원리금') {
  if (isComparableScheduleType(__scheduleViewType)) return __scheduleViewType;
  if (isComparableScheduleType(actualType)) return actualType;
  return fallback;
}

function setScheduleViewType(type) {
  __scheduleViewType = isComparableScheduleType(type) ? type : '';
}

/* 팝업 상단 세그먼트 토글의 활성 표시를 현재 보기 방식에 맞춘다.
   [2026-11-27 변경] 버튼 2개 → 1개 박스 안의 2칸 토글로 변경(공간 절약). */
function syncScheduleTypeButtons(row, actualType) {
  const active = getScheduleViewType(row, actualType, '');
  document.querySelectorAll('#schedule-type-group .schedule-seg-btn').forEach(btn => {
    const isActive = btn.dataset.scheduleType === active;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
  syncScheduleCondBalance();
}

/* [2026-11-27 추가] 조건 텍스트를 화면 가운데에 맞추는 왼쪽 균형추 폭 계산.

   구조:  [빈 칸(균형추)] [조건 텍스트] [토글][비교]
   오른쪽 버튼 영역 폭만큼 왼쪽에도 비워야 텍스트가 카드 기준 정확히 가운데에 온다.
   버튼 폭은 글자·배율에 따라 달라지므로 고정 px 대신 실제 렌더 폭을 재서
   CSS 변수(--schedule-actions-w)로 넣는다(레이아웃 확정 후 1회 측정). */
function syncScheduleCondBalance() {
  const rowEl = document.querySelector('.schedule-cond-row');
  const actions = document.querySelector('.schedule-cond-actions');
  if (!rowEl || !actions) return;

  /* 균형추 폭을 잠시 0으로 두고 버튼 영역의 "자연 폭"을 잰다.
     ⚠️ 변수를 바꾼 직후 getBoundingClientRect()를 부르면,
        브라우저가 재배치 전 값(균형추가 있던 상태)을 돌려줄 수 있다.
        취소된 레이아웃 값을 읽어 강제로 재배치시킨 뒤 측정한다. */
  rowEl.style.setProperty('--schedule-actions-w', '0px');
  void rowEl.offsetWidth;   // 강제 reflow

  const actionsWidth = actions.getBoundingClientRect().width;
  if (actionsWidth > 0) {
    rowEl.style.setProperty('--schedule-actions-w', `${Math.round(actionsWidth)}px`);
  }
}

/* 두 상환방식(원리금균등 / 원금균등)의 월별 내역과 합계를 함께 계산한다.
   비교 팝업 전용 — 같은 입력값에 방식만 바꿔 넣는다. */
function buildScheduleComparison() {
  const firstRow = document.querySelector('#mortgage-inputs .mortgage-row');
  if (!firstRow) return null;

  const inputs = readFirstRowScheduleInputs(firstRow);
  const { amt, pureRate, term, graceTerm, postTerm } = inputs;
  if (!(amt > 0) || !(term > 0) || !(pureRate > 0)) return null;

  const equal = buildAmortizationRows({ amt, pureRate, term, type: '원리금', graceTerm, postTerm });
  const fixed = buildAmortizationRows({ amt, pureRate, term, type: '원금', graceTerm, postTerm });

  const sum = (rows, key) => rows.reduce((acc, r) => acc + r[key], 0);
  const summary = (rows) => {
    const totalPrincipal = sum(rows, 'principal');
    const totalInterest = sum(rows, 'interest');
    return {
      totalPrincipal,
      totalInterest,
      totalPay: totalPrincipal + totalInterest,
      monthlyAvg: rows.length ? (totalPrincipal + totalInterest) / rows.length : 0
    };
  };

  return {
    inputs,
    equal: { rows: equal, ...summary(equal) },
    fixed: { rows: fixed, ...summary(fixed) }
  };
}

/* DSR/DTI/신DTI 결과칸에 값과 40% 초과 여부에 따른 경고 스타일을 함께 적용한다.
   기존에는 DSR/DTI/신DTI 3개 칸에 대해 동일한 if(>=40){...}else{...} 블록이
   그대로 3번 반복 작성되어 있었음. */
function applyRatioResultStyle(el, ratioPercent) {
  if (!el) return;
  el.innerText = ratioPercent.toFixed(2) + "%";
  if (ratioPercent >= 40) {
    el.style.setProperty("background-color", "#fbeceb", "important");
    el.style.color = "#c2453d";
  } else {
    el.style.setProperty("background-color", "transparent", "important");
    el.style.color = "#151b26";
  }
}

/* DSR/DTI/신DTI 결과칸을 "-"(미입력) 상태로 되돌린다. */
function resetRatioResultDisplay(el) {
  if (!el) return;
  el.innerText = "-";
  el.style.setProperty("background-color", "transparent", "important");
  el.style.color = "#151b26";
}

/* DSR/DTI/신DTI 결과칸에 입력 누락 안내문을 작은 글씨로 표시한다.
   (예: "금리 입력해주세요" / "금리,개월 입력해주세요") */
function applyRatioInputMessage(el, message) {
  if (!el || !message) return;
  el.innerText = message;
  el.style.setProperty("background-color", "transparent", "important");
  el.style.color = "#c2453d";
  el.style.fontSize = "11px";
  el.style.fontWeight = "700";
  el.style.whiteSpace = "nowrap";
}

/* DSR 최대한도(원리금/원금) 블록을 "-" 상태로 되돌린다.
   기존에는 소득이 없을 때, DSR 계산이 불가능할 때 2곳에서
   동일한 forEach 블록이 그대로 중복 작성되어 있었음. */
function formatPlainWon(value) {
  const numericValue = Number(value);
  if (!isFinite(numericValue) || numericValue <= 0) return "-";
  return `${Math.round(numericValue).toLocaleString()} 원`;
}

function resetDsrMaxBlocks() {
  ['DSR최대금액확인-원리금', 'DSR최대금액확인-원금'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.querySelector('.dsr-main-val').innerText = "-";
      const subEl = el.querySelector('.dsr-sub-val');
      if (subEl) subEl.innerText = "";
    }
  });
}

function 자동계산() {
  // 소득1(computedIncomeHidden) + "소득 추가"로 늘어난 소득2, 소득3, ... (computedIncomeHidden_2, _3, ...)를
  // 모두 합산한다. 행 개수와 무관하게 .income-computed-hidden 클래스를 가진 hidden input을 전부 더하는 방식이라
  // 아래 계산식(DSR/DTI/신DTI) 자체는 손대지 않고, 합산 대상 소득 값 하나만 그대로 넘긴다.
  let income = [...document.querySelectorAll('.income-computed-hidden')].reduce((total, el) => {
    return total + (parseFloat((el.value || "").replace(/,/g, '')) || 0);
  }, 0);

  // 소득 행 중 1개 이상 "신고소득(카드/건강/연금)" 모드를 사용 중이면
  // 합산 소득도 최대 인정액(COMBINED_DECLARE_INCOME_CAP)을 넘지 않도록 제한한다.
  const usesDeclareIncome = (typeof baseIncomeMode !== 'undefined' && baseIncomeMode === '신고') ||
                             (typeof incomeRowState !== 'undefined' && [...incomeRowState.values()].some(st => st.mode === '신고'));
  if (usesDeclareIncome && typeof COMBINED_DECLARE_INCOME_CAP !== 'undefined') {
    income = Math.min(income, COMBINED_DECLARE_INCOME_CAP);
  }

  const totalIncomeOutput = document.getElementById("totalIncomeOutput");
  if (totalIncomeOutput) {
    const totalIncomeStr = income > 0 ? Math.floor(income).toLocaleString() : "";
    totalIncomeOutput.value = totalIncomeStr;
    // 새 "소득정보" 탭 제목줄에도 같은 합산 소득을 실시간으로 보여준다 (Consult_Main.html 쪽 UI, 계산 로직과는 무관)
    if (typeof updateIncomeInfoSummary === 'function') updateIncomeInfoSummary();
    // size 속성은 "0" 기준 평균폭으로 계산되어 콤마가 섞인 숫자에는 여백이 크게 남는다.
    // 폰트 크기를 고정하고 실제 렌더링 폭(canvas measureText)에 맞춰 픽셀 단위로 꽉 차게 지정한다.
    // 여유폭을 fitNumericInputFontSize류의 전역 자동축소 스크립트가 쓰는 여유(clientWidth - 6)와
    // 맞춰줘야, 그 스크립트가 다시 실행돼도 불필요하게 글자를 줄이지 않는다 (계산 로직과는 무관한 표시 전용 처리)
    const FONT_PX = 16;
    totalIncomeOutput.style.fontSize = FONT_PX + 'px';
    totalIncomeOutput.dataset.origSize = FONT_PX + 'px'; // 전역 자동축소 스크립트가 이 값을 기준폭으로 쓰게 함
    const cs = getComputedStyle(totalIncomeOutput);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `${cs.fontWeight} ${FONT_PX}px ${cs.fontFamily}`;
    const displayText = totalIncomeStr || totalIncomeOutput.placeholder || '';
    const textWidth = ctx.measureText(displayText).width;
    totalIncomeOutput.style.width = Math.ceil(textWidth + 8) + 'px';
  }

  let sumM = 0, sumP = 0, sumI = 0;

  let totalDsrDebt = 0;
  let totalDtiDebt = 0;
  let totalNewDtiDebt = 0;
  let existingOtherDebtPayment = 0;

  const mortRows = document.querySelectorAll('#mortgage-inputs .mortgage-row');
  mortRows.forEach((row, index) => {
    const amtEl = row.querySelector('.mort-amt');
    const rateEl = row.querySelector('.mort-rate');
    const stRateEl = row.querySelector('.mort-st-rate');
    const termEl = row.querySelector('.mort-term');
    const typeEl = row.querySelector('.mort-type');
    const categoryEl = row.querySelector('.mort-loan-category');
    const loanCategory = categoryEl ? categoryEl.value : "이자만";

    const amt = amtEl ? (parseFloat(amtEl.value.replace(/,/g, '')) || 0) : 0;
    const pureRate = rateEl ? (parseFloat(rateEl.value) / 100 || 0) : 0;
    // [2026-11-11 변경] ST금리는 본건(첫 행)에만 반영한다.
    //  보유대출(추가대출) 행은 ST금리를 계산하지 않는다(칸도 숨김).
    const stRateValue = (index === 0 && stRateEl) ? (parseFloat(stRateEl.value) || 0) : 0;
    const combinedRate = (pureRate * 100 + stRateValue) / 100;
    const term = termEl ? (parseInt(termEl.value) || 0) : 0;
    const type = typeEl ? typeEl.value : "원리금";

    // [2026-11-20 추가] 메모줄 '제외' 체크가 켜진 행은 DSR·DTI·신DTI 합산에서 통째로 빠진다.
    //  · 입력값은 그대로 두고 계산만 건너뜀(체크 해제하면 원래대로 복귀)
    //  · [2026-11-20 변경] 본건(첫 행)에는 제외 체크박스를 두지 않으므로, 혹시 클래스가 남아 있어도 무시한다.
    if (index > 0 && row.classList.contains('is-dsr-excluded')) return;

    // [연간원리금 직접입력] 구분이 "연간원리금"이면 금액·금리·개월수 대신
    // 입력한 연간 원리금 총액을 그대로 DSR·DTI·신DTI 부담액으로 사용한다.
    // (원금/이자 구분이 없으므로 세 지표 모두 같은 금액을 반영한다)
    if (loanCategory === "연간원리금") {
      const annualEl = row.querySelector('.mort-annual');
      const annualAmt = annualEl ? (parseFloat(annualEl.value.replace(/,/g, '')) || 0) : 0;
      if (!(annualAmt > 0)) return;
      if (index === 0) {
        totalDsrDebt += annualAmt;
        totalDtiDebt += annualAmt;
        totalNewDtiDebt += annualAmt;
        // 월별 상환 스케줄 요약(합계/원금/이자)에는 원금·이자 구분이 없으므로 합계에만 반영한다.
        sumM += annualAmt / 12;
      } else {
        totalDsrDebt += annualAmt;
        totalDtiDebt += annualAmt;
        totalNewDtiDebt += annualAmt;
        existingOtherDebtPayment += annualAmt;
      }
      return;
    }

    // 금액·금리·개월수가 덜 입력된 행은 계산에서 제외한다.
    // (예: 금액만 입력하고 금리/개월수가 빈 행이 들어오면 계산값이 NaN이 되어 화면 전체가 깨짐)
    // [2026-11-11 수정] 전세대·이자만은 만기일시(원금 미상환)라 개월수를 쓰지 않는다.
    //  (화면에서도 개월수 칸이 숨겨져 값이 비어 있다)
    //  → 이 구분들은 개월수가 없어도 계산에서 제외하지 않는다.
    //    예전에는 term > 0 조건에 걸려 DSR/DTI가 0.00%로 나왔다.
    const isInterestOnlyCategory = (loanCategory === "전세대" || loanCategory === "이자만");
    if (!(amt > 0) || !(combinedRate > 0) || (!isInterestOnlyCategory && !(term > 0))) return;

    const { graceTerm, postTerm } = getGraceAdjustedTerm(row, term);

    // [신DTI 산정 기간] 본건(index 0) 행의 "입력 개월수"를 기준으로 180개월 상한을 적용한다.
    //   · 입력 180개월 미만 → 입력값 그대로
    //   · 입력 180개월 이상 → 180개월로 고정
    //   -> 본건이 주담대인지 여부와 무관하게 동일하게 동작한다(기본값이 주담대일 뿐 사용자 변경 가능).
    //   전세대/이자만(원금 미반영)은 원금 계산이 없어 환산이 필요 없다.
    const NEW_DTI_MAX_TERM = 180;
    // 본건(index 0)은 입력 기간과 무관하게 항상 180개월 상한을 적용한다.
    //  · 본건이 주담대(신DTI 대상)인 경우에도 360개월 입력이면 180개월로 계산되어야 한다.
    //  · 입력이 180개월 미만이면 입력값 그대로 쓴다(min).
    const isNewDtiTarget = (index === 0);
    let fixPostTerm;
    if (isNewDtiTarget && term > 0) {
      const newDtiBaseTerm = Math.min(term, NEW_DTI_MAX_TERM);
      let fixGrace = graceTerm >= newDtiBaseTerm ? Math.max(newDtiBaseTerm - 1, 0) : graceTerm;
      fixPostTerm = newDtiBaseTerm - fixGrace;
    } else {
      fixPostTerm = postTerm;
    }
    if (fixPostTerm <= 0) fixPostTerm = 1;

    let monthlyRes;
    if (type === "만기") {
        const mInt = amt * pureRate / 12;
        monthlyRes = { 월상환금액: mInt, 첫달원금: 0, 첫달이자: mInt };
    } else if (type === "원리금") {
        if (graceTerm > 0) {
            const mInt = amt * pureRate / 12;
            monthlyRes = { 월상환금액: mInt, 첫달원금: 0, 첫달이자: mInt };
        } else {
            monthlyRes = 원리금균등_계산대출(amt, pureRate, term);
        }
    } else {
        if (graceTerm > 0) {
            const mInt = amt * pureRate / 12;
            monthlyRes = { 월상환금액: mInt, 첫달원금: 0, 첫달이자: mInt };
        } else {
            monthlyRes = 원금균등_월부담액(amt, pureRate, term);
        }
    }

    let annualTotal = 0, fixAnnualTotal = 0;
    let annualInterest = 0, fixAnnualInterest = 0;

    const years = postTerm / 12 || 1;
    const fixYears = fixPostTerm / 12 || 1;

    if (type === "만기") {
      annualInterest = amt * combinedRate;
      fixAnnualInterest = amt * combinedRate;
      // 만기일시는 매달 이자만 내고 원금은 만기에 한 번에 상환하는 방식이다.
      // 따라서 본건/추가대출 모두 DSR 연간 부담액에는 "연간 이자"만 들어간다.
      //
      // [수정] 예전에는 추가행(index > 0)에 대해 amt * 12 / postTerm(기간환산 원금)을
      // 더했다. 이 때문에 추가대출을 만기일시로 잡으면 만기가 짧을수록 연간 부담이
      // 원금의 100%(24개월이면 1.5억 → 7,500만)까지 치솟아 DSR이 폭증했다.
      // (예: 소득 8,500만 / 본건 2.5억 원리금 / 추가 1.5억 만기일시 24개월 → 122.96%)
      // 만기일시의 연간 부담은 이자뿐이므로 원금환산을 더하지 않는다.
      annualTotal = annualInterest;
      fixAnnualTotal = fixAnnualInterest;
    } else if (type === "원리금") {
      const calc = 원리금균등_계산대출(amt, combinedRate, postTerm);
      const fix = 원리금균등_계산대출(amt, combinedRate, fixPostTerm);
      annualTotal = calc.월상환금액 * 12;
      fixAnnualTotal = fix.월상환금액 * 12;

      const totalInterest = (calc.월상환금액 * postTerm) - amt;
      annualInterest = totalInterest > 0 ? (totalInterest / years) : 0;

      const fixTotalInterest = (fix.월상환금액 * fixPostTerm) - amt;
      fixAnnualInterest = fixTotalInterest > 0 ? (fixTotalInterest / fixYears) : 0;
    } else if (type === "원금") {
      const calcA = 원금균등_연간계산(amt, combinedRate, postTerm);
      const fixA = 원금균등_연간계산(amt, combinedRate, fixPostTerm);
      annualTotal = calcA.대출합계;
      fixAnnualTotal = fixA.대출합계;

      annualInterest = amt * combinedRate * (postTerm + 1) / (postTerm * 2);
      fixAnnualInterest = amt * combinedRate * (fixPostTerm + 1) / (fixPostTerm * 2);
    }

    // [DSR/DTI 산정 규칙] 첨부한 정산표 기준(본건 단독).
    //   · 연 원금상환액 = 대출금 × 12 / 개월수           → 3억/360개월 = 10,000,000
    //   · 원리금균등 연이자 = 월상환금 × 12 − 연 원금상환액 → 21,592,577
    //   · 원금균등 연이자   = 대출금 × 금리 × (n+1) / (2n)  → 300,000,000×10%×361/720 = 15,041,667
    //   · 총 원리금상환액(연) = 연 원금 + 연 이자
    //   · DSR = DTI = 신DTI = 총 원리금상환액 / 연소득 × 100
    //       원리금균등 → 31,592,577 / 50,000,000 = 63.19%
    //       원금균등   → 25,041,667 / 50,000,000 = 50.08%
    //   · 만기일시   : 연이자 = 대출금 × 금리, 연원금 = 대출금 × 12 / 120개월(10년 고정)
    //       → 3억 만기 10% 360개월: 연원금 30,000,000 + 연이자 30,000,000 = 60,000,000 (120.00%)
    //   · 만기일시의 연 원금산정 기간은 입력 개월수와 무관하게 120개월(10년)로 고정한다.
    const MANGGI_PRINCIPAL_TERM = 120;
    // [이자만 분기] 대출종류가 "이자만"(구 전세대 포함)인 행은 원금을 상환하지 않는 대출로 본다.
    // 원금 반영을 0으로 두고 이자만 반영하며, 본건/보유 구분 없이 동일 적용한다.
    const isInterestOnlyLoan = (loanCategory === "이자만" || loanCategory === "전세대");
    const isJeonseLoan = isInterestOnlyLoan; // 기존 변수명 호환
    const principalTerm = (type === "만기")
      ? Math.min(term > 0 ? term : MANGGI_PRINCIPAL_TERM, MANGGI_PRINCIPAL_TERM)
      : term;
    const annualPrincipalAmt = (isJeonseLoan || principalTerm <= 0) ? 0 : (amt * 12 / principalTerm);
    const annualInterestForRow = (type === "만기")
      ? (amt * combinedRate)
      : (type === "원금")
        ? (amt * combinedRate * (term + 1) / (term * 2))
        : Math.max((원리금균등_계산대출(amt, combinedRate, term).월상환금액 * 12) - (amt * 12 / term), 0);
    const dsrAnnualForRow = annualPrincipalAmt + annualInterestForRow;

    // [DTI·신DTI용 보유대출 연이자] 정산표 기준: 원리금균등은 "월상환금 × 12 − 연 원금상환액(대출금×12÷기간)".
    //   신용대 5천만 60개월 기준 → 5%: 1,322,740 / 8%: 2,165,837 (정산표와 일치)
    const heldInterestAmt = (type === "만기")
      ? (amt * combinedRate)
      : (type === "원금")
        ? (amt * combinedRate * (term + 1) / (term * 2))
        : Math.max((원리금균등_계산대출(amt, combinedRate, term).월상환금액 * 12) - (amt * 12 / term), 0);
    const newDtiPrincipalTerm = (type === "만기")
      ? Math.min(fixPostTerm > 0 ? fixPostTerm : MANGGI_PRINCIPAL_TERM, MANGGI_PRINCIPAL_TERM)
      : fixPostTerm;
    const newDtiPrincipalAmt = (isJeonseLoan || newDtiPrincipalTerm <= 0) ? 0 : (amt * 12 / newDtiPrincipalTerm);
    const newDtiInterestAmt = (type === "만기")
      ? (amt * combinedRate)
      : (type === "원금")
        ? (amt * combinedRate * (fixPostTerm + 1) / (fixPostTerm * 2))
        : Math.max((원리금균등_계산대출(amt, combinedRate, fixPostTerm).월상환금액 * 12) - newDtiPrincipalAmt, 0);

    // 주담대 건수 — 신DTI는 주담대가 2건 이상일 때만 산정한다.
    // [2026-11-20 추가] 계산제외(is-dsr-excluded) 행은 건수에서 빼야 한다.
    const mortgageLoanCount = [...document.querySelectorAll('#mortgage-inputs .mortgage-row:not(.is-dsr-excluded) .mort-loan-category')]
      .filter(el => el.value === "주담대").length;
    const applyNewDti = mortgageLoanCount >= 2;

    if (index === 0) {
      totalDsrDebt += dsrAnnualForRow;
      totalDtiDebt += dsrAnnualForRow;
      // [신DTI 본건] 입력 기간에 대해 "최대 180개월" 상한을 적용한 값으로 별도 합산한다.
      //   · 360개월 입력 → 180개월로 재계산
      //   · 180개월 미만(120 등) → 입력값 그대로
      //   DSR·DTI는 위처럼 입력 기간 그대로 계산하고, 신DTI만 이 값을 쓴다.
      totalNewDtiDebt += (type === "만기")
        ? dsrAnnualForRow
        : (newDtiPrincipalAmt + newDtiInterestAmt);

      sumM += monthlyRes.월상환금액;
      sumP += monthlyRes.첫달원금;
      sumI += monthlyRes.첫달이자;
    } else {
      // [보유대출 분기 — 신DTI 포함 공통 규칙]
      //   · 전세대 / 이자만            : 원금 미반영 → DSR·DTI·신DTI 모두 "연이자만"
      //   · 주담대                     : DSR·DTI·신DTI 모두 "연 원금 + 연 이자" 전액
      //   · 신용대 / 원리금 (비주담대)   : DSR (원금+이자) / DTI·신DTI (이자만)
      //  검증값(본건 3억 8% 180개월 / 신용대 5천만 8% 60개월 / 주담대 5천만 8% 360개월):
      //    신DTI = 34,403,475 + 2,165,837 + 4,402,587 = 40,971,899 → 81.94%
      if (isInterestOnlyLoan) {
        totalDsrDebt += heldInterestAmt;
        totalDtiDebt += heldInterestAmt;
        totalNewDtiDebt += heldInterestAmt;
      } else if (loanCategory === "주담대") {
        totalDsrDebt += dsrAnnualForRow;
        totalDtiDebt += dsrAnnualForRow;
        totalNewDtiDebt += dsrAnnualForRow;
      } else {
        totalDsrDebt += dsrAnnualForRow;
        totalDtiDebt += heldInterestAmt;
        totalNewDtiDebt += heldInterestAmt;
      }

      existingOtherDebtPayment += dsrAnnualForRow;
    }
  });

  const 월합계El = document.getElementById("월합계");
  const 월원금El = document.getElementById("월원금");
  const 월이자El = document.getElementById("월이자");
  if (월합계El) 월합계El.innerText = Math.round(sumM).toLocaleString() + " 원";
  if (월원금El) 월원금El.innerText = Math.round(sumP).toLocaleString() + " 원";
  if (월이자El) 월이자El.innerText = Math.round(sumI).toLocaleString() + " 원";

  const dsrCheckEl = document.getElementById("DSR확인");
  const dtiCheckEl = document.getElementById("DIT확인");
  const newDtiCheckEl = document.getElementById("신DTI확인");

  if (income > 0) {
    const inputState = (typeof getMortgageRowsInputState === 'function') ? getMortgageRowsInputState() : { message: '' };
    const finalDsr = (totalDsrDebt / income) * 100;
    const finalDti = (totalDtiDebt / income) * 100;
    const finalNewDti = (totalNewDtiDebt / income) * 100;

    // 입력 누락(금리/개월) 안내를 DSR·DTI 표시 행에 보여준다.
    //   · 금리만 누락  → "금리 입력해주세요"
    //   · 금리·개월수 누락 → "금리,개월 입력해주세요"
    //   · 누락 없음   → 정상 비율 표시
    if (inputState.message) {
      applyRatioInputMessage(dsrCheckEl, inputState.message);
      applyRatioInputMessage(dtiCheckEl, inputState.message);
      applyRatioInputMessage(newDtiCheckEl, inputState.message);
    } else {
      applyRatioResultStyle(dsrCheckEl, finalDsr);
      applyRatioResultStyle(dtiCheckEl, finalDti);
      applyRatioResultStyle(newDtiCheckEl, finalNewDti);
    }

    const firstRow = document.querySelector('#mortgage-inputs .mortgage-row');
    if (firstRow) {
      const pureRate1 = parseFloat(firstRow.querySelector('.mort-rate').value) / 100 || 0;
      const stRateValue1 = parseFloat(firstRow.querySelector('.mort-st-rate').value) || 0;
      const combinedRate1 = pureRate1 + (stRateValue1 / 100);
      const term1 = parseInt(firstRow.querySelector('.mort-term').value) || 0;

      const { postTerm: postTerm1 } = getGraceAdjustedTerm(firstRow, term1);

      let ltvCapAmount = Infinity;
      const ltvMax = calculateLtvMaxAmount();
      if (ltvMax !== null) ltvCapAmount = ltvMax;

      // 본건 금액이 비어 있어도 이자/기간을 알 수 없으면 최대금액을 계산할 수 없다.
      const firstAmt1 = parseFloat((firstRow.querySelector('.mort-amt')?.value || '').replace(/,/g, '')) || 0;
      // 본건 구분이 "연간원리금"이면 금액·금리·개월수가 없으므로 최대가능금액을 산정하지 않는다.
      const firstCategory1 = firstRow.querySelector('.mort-loan-category')?.value || '';
      if (firstCategory1 === '연간원리금') {
        resetDsrMaxBlocks();
      } else if (firstAmt1 <= 0) {
        resetDsrMaxBlocks();
      } else if (combinedRate1 > 0 && term1 > 0) {
        const mRate = combinedRate1 / 12;
        const annualPaymentPerUnit원리금 = (mRate / (1 - Math.pow(1 + mRate, -postTerm1))) * 12;
        const annualPaymentPerUnit원금 = (6 * mRate * (1 + 1 / postTerm1)) + (12 / postTerm1);

        const selectedLimitRadio = document.querySelector('input[name="dsr_limit_rate"]:checked');
        const selectedLimitRate = selectedLimitRadio ? (parseFloat(selectedLimitRadio.value) || 40) : 40;
        const maxTotalAnnualPayment = income * (selectedLimitRate / 100);
        const availableForMortgage = maxTotalAnnualPayment - existingOtherDebtPayment;

        const setDsrBlockValues = (elId, rawLoanVal) => {
          const containerEl = document.getElementById(elId);
          if (!containerEl) return;
          const mainEl = containerEl.querySelector('.dsr-main-val');
          const subEl = containerEl.querySelector('.dsr-sub-val');

          if (rawLoanVal <= 0 || !isFinite(rawLoanVal)) {
            if (mainEl) mainEl.innerText = "-";
            if (subEl) subEl.innerText = "";
            return;
          }

          const formattedIncomeMax = formatPlainWon(Math.round(rawLoanVal));
          if (ltvCapAmount !== Infinity && ltvCapAmount <= 0) {
            if (mainEl) mainEl.innerText = "대출 불가";
            if (subEl) subEl.innerText = "";
          } else if (ltvCapAmount !== Infinity && rawLoanVal > ltvCapAmount) {
            const formattedLtv = formatPlainWon(Math.round(ltvCapAmount));
            if (mainEl) mainEl.innerText = formattedLtv;
            if (subEl) subEl.innerText = "";
          } else {
            if (mainEl) mainEl.innerText = formattedIncomeMax;
            if (subEl) subEl.innerText = "";
          }
        };

        const rw = document.getElementById("DSR최대금액확인-원리금");
        const rg = document.getElementById("DSR최대금액확인-원금");
        if (availableForMortgage <= 0) {
          // DSR 여유가 없는 경우: 남은 여유가 음수면 비율이 40%를 넘고 있으므로
          // 최대가능금액 칸에도 그 사실을 직관적으로 보여준다.
          if (rw) { rw.querySelector('.dsr-main-val').innerText = "한도 초과"; const rwSub = rw.querySelector('.dsr-sub-val'); if (rwSub) rwSub.innerText = `(${formatKoreanAmount(Math.round(existingOtherDebtPayment))})`; }
          if (rg) { rg.querySelector('.dsr-main-val').innerText = "한도 초과"; const rgSub = rg.querySelector('.dsr-sub-val'); if (rgSub) rgSub.innerText = `(${formatKoreanAmount(Math.round(existingOtherDebtPayment))})`; }
        } else {
          const maxLoan원리금 = availableForMortgage / annualPaymentPerUnit원리금;
          const maxLoan원금 = availableForMortgage / annualPaymentPerUnit원금;
          setDsrBlockValues("DSR최대금액확인-원리금", maxLoan원리금);
          setDsrBlockValues("DSR최대금액확인-원금", maxLoan원금);
        }
      } else {
        resetDsrMaxBlocks();
      }
    }
  } else {
    resetRatioResultDisplay(dsrCheckEl);
    resetRatioResultDisplay(dtiCheckEl);
    resetRatioResultDisplay(newDtiCheckEl);
    resetDsrMaxBlocks();
  }
  // 새 "DSR정보"/"대출정보" 탭 제목줄에도 같은 DSR/DTI/신DTI 값을 실시간으로 보여준다
  // (Consult_Main.html 쪽 UI, 계산 로직과는 무관)
  if (typeof updateDsrInfoSummary === 'function') updateDsrInfoSummary();
  if (typeof updateLoanInfoSummary === 'function') updateLoanInfoSummary();

  updateLtvMaxAmount();
  if (typeof updateMortgageReductionButtons === 'function') updateMortgageReductionButtons();
  
  setTimeout(() => {
    if (typeof refreshDsrMaxFontSizeStably === 'function') refreshDsrMaxFontSizeStably();
    else if (typeof adjustDsrMaxFontSize === 'function') adjustDsrMaxFontSize();
    if (typeof adjustTableFontSize === 'function') adjustTableFontSize();
    if (typeof adjustDsrToggleFontSize === 'function') adjustDsrToggleFontSize();
    if (typeof fitAllNumericInputFontSizes === 'function') fitAllNumericInputFontSizes();
  }, 0);
}