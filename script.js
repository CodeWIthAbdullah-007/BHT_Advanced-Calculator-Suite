const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const History = {
    items: [],
    load() {
        try {
            const data = localStorage.getItem('calcSuiteHistory');
            this.items = data ? JSON.parse(data) : [];
        } catch (e) {
            this.items = [];
        }
    },
    save() {
        localStorage.setItem('calcSuiteHistory', JSON.stringify(this.items));
    },
    add(calc, expr, result) {
        this.items.unshift({
            calc, expr, result,
            time: new Date().toISOString()
        });
        if (this.items.length > 100) this.items.pop();
        this.save();
    },
    clear() {
        this.items = [];
        this.save();
    }
};

History.load();

function showToast(msg, isError = false) {
    const toast = $('#toast');
    toast.textContent = msg;
    toast.className = 'toast show' + (isError ? ' error' : '');
    setTimeout(() => toast.classList.remove('show'), 2500);
}

function renderHistory() {
    const list = $('#historyList');
    if (History.items.length === 0) {
        list.innerHTML = '<p class="placeholder">No history yet</p>';
        return;
    }
    list.innerHTML = History.items.map(item => {
        const t = new Date(item.time);
        const timeStr = t.toLocaleString();
        return `
            <div class="history-item">
                <div>
                    <div class="h-calc">${item.calc}</div>
                    <div class="h-expr">${item.expr}</div>
                    <div class="h-time">${timeStr}</div>
                </div>
                <div class="h-result">${item.result}</div>
            </div>
        `;
    }).join('');
}

$$('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const target = btn.dataset.target;
        $$('.nav-btn').forEach(b => b.classList.remove('active'));
        $$('.calc-panel').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        $('#' + target).classList.add('active');
        if (target === 'history') renderHistory();
    });
});

$('#clearHistoryBtn').addEventListener('click', () => {
    if (History.items.length === 0) {
        showToast('History is already empty', true);
        return;
    }
    History.clear();
    renderHistory();
    showToast('History cleared');
});

let stdCurrent = '0';
let stdPrev = '';
let stdOp = null;
let stdReset = false;

const stdDisplay = $('#stdDisplay');
const prevDisplay = $('#prevDisplay');

function stdUpdateDisplay() {
    stdDisplay.value = stdCurrent;
    if (stdOp) {
        const symbol = { '+': '+', '-': '−', '*': '×', '/': '÷' }[stdOp];
        prevDisplay.textContent = `${stdPrev} ${symbol}`;
    } else {
        prevDisplay.textContent = '';
    }
}

function stdCompute() {
    const a = parseFloat(stdPrev);
    const b = parseFloat(stdCurrent);
    if (isNaN(a) || isNaN(b)) return;
    let r;
    switch (stdOp) {
        case '+': r = a + b; break;
        case '-': r = a - b; break;
        case '*': r = a * b; break;
        case '/':
            if (b === 0) { showToast('Cannot divide by zero', true); return 'Error'; }
            r = a / b; break;
    }
    r = Math.round(r * 1e10) / 1e10;
    return r;
}

$$('[data-num]').forEach(btn => {
    btn.addEventListener('click', () => {
        const num = btn.dataset.num;
        if (stdReset) {
            stdCurrent = num === '.' ? '0.' : num;
            stdReset = false;
        } else {
            if (num === '.' && stdCurrent.includes('.')) return;
            if (stdCurrent === '0' && num !== '.') {
                stdCurrent = num;
            } else {
                stdCurrent += num;
            }
        }
        stdUpdateDisplay();
    });
});

$$('[data-op]').forEach(btn => {
    btn.addEventListener('click', () => {
        if (stdOp && !stdReset) {
            const r = stdCompute();
            if (r === 'Error') return;
            stdCurrent = String(r);
        }
        stdPrev = stdCurrent;
        stdOp = btn.dataset.op;
        stdReset = true;
        stdUpdateDisplay();
    });
});

$$('[data-action]').forEach(btn => {
    btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        if (action === 'clear') {
            stdCurrent = '0';
            stdPrev = '';
            stdOp = null;
            stdReset = false;
        } else if (action === 'delete') {
            if (stdReset) return;
            stdCurrent = stdCurrent.length > 1 ? stdCurrent.slice(0, -1) : '0';
        } else if (action === 'percent') {
            stdCurrent = String(parseFloat(stdCurrent) / 100);
        } else if (action === 'equals') {
            if (!stdOp || stdReset) return;
            const expr = `${stdPrev} ${stdOp} ${stdCurrent}`;
            const r = stdCompute();
            if (r === 'Error') {
                stdCurrent = 'Error';
            } else {
                History.add('Standard', expr, String(r));
                stdCurrent = String(r);
            }
            stdPrev = '';
            stdOp = null;
            stdReset = true;
        }
        stdUpdateDisplay();
    });
});

document.addEventListener('keydown', (e) => {
    if (!$('#standard').classList.contains('active')) return;
    const k = e.key;
    if (/[0-9.]/.test(k)) {
        document.querySelector(`[data-num="${k}"]`)?.click();
    } else if (['+', '-', '*', '/'].includes(k)) {
        document.querySelector(`[data-op="${k}"]`)?.click();
    } else if (k === 'Enter' || k === '=') {
        e.preventDefault();
        document.querySelector('[data-action="equals"]')?.click();
    } else if (k === 'Backspace') {
        document.querySelector('[data-action="delete"]')?.click();
    } else if (k === 'Escape') {
        document.querySelector('[data-action="clear"]')?.click();
    }
});

let sciExpr = '0';
const sciDisplay = $('#sciDisplay');
const sciPrev = $('#sciPrev');

function sciUpdate() {
    sciDisplay.value = sciExpr;
}

function factorial(n) {
    if (n < 0 || !Number.isInteger(n)) return NaN;
    if (n > 170) return Infinity;
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
}

function safeEval(expr) {
    try {
        let processed = expr
            .replace(/π/g, 'Math.PI')
            .replace(/(?<!\w)e(?!xp|\d)/g, 'Math.E')
            .replace(/sin\(/g, 'Math.sin(')
            .replace(/cos\(/g, 'Math.cos(')
            .replace(/tan\(/g, 'Math.tan(')
            .replace(/log\(/g, 'Math.log10(')
            .replace(/ln\(/g, 'Math.log(')
            .replace(/sqrt\(/g, 'Math.sqrt(')
            .replace(/\^/g, '**');

        if (processed.includes('!')) {
            const match = processed.match(/(\d+)!/);
            if (match) {
                processed = processed.replace(/(\d+)!/, String(factorial(parseInt(match[1]))));
            }
        }

        if (!/^[0-9+\-*/.()Math.sincotanlgeqrpIE !]+$/.test(processed.replace(/\*\*/g, '^'))) {
            throw new Error('Invalid');
        }

        const result = Function('"use strict"; return (' + processed + ')')();
        if (typeof result !== 'number' || !isFinite(result)) {
            throw new Error('Invalid result');
        }
        return Math.round(result * 1e10) / 1e10;
    } catch (e) {
        return null;
    }
}

$$('[data-sci-num]').forEach(btn => {
    btn.addEventListener('click', () => {
        const num = btn.dataset.sciNum;
        if (sciExpr === '0' && num !== '.') {
            sciExpr = num;
        } else {
            if (num === '.' && /\.\d*$/.test(sciExpr)) return;
            sciExpr += num;
        }
        sciUpdate();
    });
});

$$('[data-sci-op]').forEach(btn => {
    btn.addEventListener('click', () => {
        const op = btn.dataset.sciOp;
        const last = sciExpr.slice(-1);
        if (['+', '-', '*', '/', '^'].includes(last) && op !== '-') {
            sciExpr = sciExpr.slice(0, -1) + op;
        } else {
            sciExpr += op;
        }
        sciUpdate();
    });
});

$$('[data-func]').forEach(btn => {
    btn.addEventListener('click', () => {
        const f = btn.dataset.func;
        if (sciExpr === '0' && f !== ')') {
            sciExpr = f;
        } else {
            sciExpr += f;
        }
        sciUpdate();
    });
});

$$('[data-const]').forEach(btn => {
    btn.addEventListener('click', () => {
        const c = btn.dataset.const;
        if (sciExpr === '0') {
            sciExpr = c;
        } else {
            sciExpr += c;
        }
        sciUpdate();
    });
});

$$('[data-sci-action]').forEach(btn => {
    btn.addEventListener('click', () => {
        const action = btn.dataset.sciAction;
        if (action === 'clear') {
            sciExpr = '0';
            sciPrev.textContent = '';
        } else if (action === 'delete') {
            sciExpr = sciExpr.length > 1 ? sciExpr.slice(0, -1) : '0';
        } else if (action === 'percent') {
            sciExpr = String(parseFloat(sciExpr) / 100);
        } else if (action === 'equals') {
            const result = safeEval(sciExpr);
            if (result === null) {
                showToast('Invalid expression', true);
                return;
            }
            sciPrev.textContent = sciExpr + ' =';
            History.add('Scientific', sciExpr, String(result));
            sciExpr = String(result);
        }
        sciUpdate();
    });
});

$('#calcAge').addEventListener('click', () => {
    const birth = $('#birthDate').value;
    if (!birth) {
        showToast('Please select your date of birth', true);
        return;
    }
    const birthDate = new Date(birth);
    const targetDate = $('#ageAtDate').value ? new Date($('#ageAtDate').value) : new Date();

    if (birthDate > targetDate) {
        showToast('Birth date cannot be after target date', true);
        return;
    }

    let years = targetDate.getFullYear() - birthDate.getFullYear();
    let months = targetDate.getMonth() - birthDate.getMonth();
    let days = targetDate.getDate() - birthDate.getDate();

    if (days < 0) {
        months--;
        const prevMonth = new Date(targetDate.getFullYear(), targetDate.getMonth(), 0);
        days += prevMonth.getDate();
    }
    if (months < 0) {
        years--;
        months += 12;
    }

    const totalDays = Math.floor((targetDate - birthDate) / (1000 * 60 * 60 * 24));
    const totalMonths = years * 12 + months;
    const totalHours = totalDays * 24;

    const result = `
        <div class="result-content">
            <h3>${years} years, ${months} months, ${days} days</h3>
            <p>or ${totalMonths} months</p>
            <p>or ${totalDays.toLocaleString()} days</p>
            <p>or ${totalHours.toLocaleString()} hours</p>
        </div>
    `;
    $('#ageResult').innerHTML = result;
    History.add('Age', birth + ' → ' + targetDate.toLocaleDateString(), `${years}y ${months}m ${days}d`);
});

$('#calcDateDiff').addEventListener('click', () => {
    const from = $('#dateFrom').value;
    const to = $('#dateTo').value;
    if (!from || !to) {
        showToast('Please select both dates', true);
        return;
    }
    const fromDate = new Date(from);
    const toDate = new Date(to);

    if (fromDate > toDate) {
        showToast('From date must be before To date', true);
        return;
    }

    const diff = Math.abs(toDate - fromDate);
    const totalDays = Math.floor(diff / (1000 * 60 * 60 * 24));
    const weeks = Math.floor(totalDays / 7);
    const totalHours = totalDays * 24;
    const totalMinutes = totalHours * 60;

    let years = toDate.getFullYear() - fromDate.getFullYear();
    let months = toDate.getMonth() - fromDate.getMonth();
    let days = toDate.getDate() - fromDate.getDate();
    if (days < 0) {
        months--;
        const pm = new Date(toDate.getFullYear(), toDate.getMonth(), 0);
        days += pm.getDate();
    }
    if (months < 0) {
        years--;
        months += 12;
    }

    const result = `
        <div class="result-content">
            <h3>${years}y ${months}m ${days}d</h3>
            <p>${totalDays.toLocaleString()} total days</p>
            <p>${weeks.toLocaleString()} weeks</p>
            <p>${totalHours.toLocaleString()} hours</p>
            <p>${totalMinutes.toLocaleString()} minutes</p>
        </div>
    `;
    $('#dateDiffResult').innerHTML = result;
    History.add('Date Diff', from + ' → ' + to, totalDays + ' days');
});

let bmiUnit = 'metric';

$$('.unit-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        $$('.unit-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        bmiUnit = btn.dataset.unit;
        if (bmiUnit === 'metric') {
            $('#weightUnit').textContent = '(kg)';
            $('#heightUnit').textContent = '(cm)';
        } else {
            $('#weightUnit').textContent = '(lbs)';
            $('#heightUnit').textContent = '(inches)';
        }
    });
});

$('#calcBmi').addEventListener('click', () => {
    const w = parseFloat($('#bmiWeight').value);
    const h = parseFloat($('#bmiHeight').value);
    if (!w || !h || w <= 0 || h <= 0) {
        showToast('Enter valid weight and height', true);
        return;
    }
    let bmi;
    if (bmiUnit === 'metric') {
        bmi = w / Math.pow(h / 100, 2);
    } else {
        bmi = (w / Math.pow(h, 2)) * 703;
    }
    bmi = Math.round(bmi * 10) / 10;

    let category, color, msg;
    if (bmi < 18.5) {
        category = 'Underweight';
        color = '#fbbf24';
        msg = 'Consider gaining some healthy weight';
    } else if (bmi < 25) {
        category = 'Normal weight';
        color = '#4ade80';
        msg = 'You have a healthy body weight';
    } else if (bmi < 30) {
        category = 'Overweight';
        color = '#fbbf24';
        msg = 'Consider a balanced diet and exercise';
    } else {
        category = 'Obese';
        color = '#f87171';
        msg = 'Consult a healthcare professional';
    }

    const result = `
        <div class="result-content">
            <h3>${bmi}</h3>
            <span class="tag" style="background:${color}22;color:${color}">${category}</span>
            <p style="margin-top:10px">${msg}</p>
        </div>
    `;
    $('#bmiResult').innerHTML = result;
    History.add('BMI', `${w}${bmiUnit === 'metric' ? 'kg' : 'lbs'}, ${h}${bmiUnit === 'metric' ? 'cm' : 'in'}`, String(bmi));
});

$('#calcPct1').addEventListener('click', () => {
    const x = parseFloat($('#pct1X').value);
    const y = parseFloat($('#pct1Y').value);
    if (isNaN(x) || isNaN(y)) {
        showToast('Enter valid numbers', true);
        return;
    }
    const r = (x / 100) * y;
    $('#pct1Result').textContent = `${x}% of ${y} = ${r}`;
    History.add('Percentage', `${x}% of ${y}`, String(r));
});

$('#calcPct2').addEventListener('click', () => {
    const x = parseFloat($('#pct2X').value);
    const y = parseFloat($('#pct2Y').value);
    if (isNaN(x) || isNaN(y) || y === 0) {
        showToast('Enter valid numbers (Y cannot be 0)', true);
        return;
    }
    const r = (x / y) * 100;
    $('#pct2Result').textContent = `${x} is ${r.toFixed(2)}% of ${y}`;
    History.add('Percentage', `${x} is what % of ${y}`, r.toFixed(2) + '%');
});

$('#calcPct3').addEventListener('click', () => {
    const from = parseFloat($('#pct3From').value);
    const to = parseFloat($('#pct3To').value);
    if (isNaN(from) || isNaN(to) || from === 0) {
        showToast('Enter valid numbers (original cannot be 0)', true);
        return;
    }
    const change = ((to - from) / Math.abs(from)) * 100;
    const arrow = change >= 0 ? '↑' : '↓';
    $('#pct3Result').textContent = `${arrow} ${Math.abs(change).toFixed(2)}% ${change >= 0 ? 'increase' : 'decrease'}`;
    History.add('Percentage', `${from} → ${to}`, change.toFixed(2) + '%');
});

$('#calcDiscount').addEventListener('click', () => {
    const price = parseFloat($('#origPrice').value);
    const disc = parseFloat($('#discPercent').value);
    if (isNaN(price) || isNaN(disc) || price < 0 || disc < 0 || disc > 100) {
        showToast('Enter valid price and discount (0-100%)', true);
        return;
    }
    const savings = (price * disc) / 100;
    const final = price - savings;

    const result = `
        <div class="result-content">
            <h3>$${final.toFixed(2)}</h3>
            <p>Original: $${price.toFixed(2)}</p>
            <p>Discount: ${disc}% (−$${savings.toFixed(2)})</p>
            <p style="color:var(--success);margin-top:6px">You save $${savings.toFixed(2)}</p>
        </div>
    `;
    $('#discountResult').innerHTML = result;
    History.add('Discount', `$${price} − ${disc}%`, '$' + final.toFixed(2));
});

function populateGrades() {
    const scale = parseInt($('#gpaScale').value);
    const grades = scale === 4 ?
        [['A+', 4.0], ['A', 4.0], ['A-', 3.7], ['B+', 3.3], ['B', 3.0], ['B-', 2.7], ['C+', 2.3], ['C', 2.0], ['C-', 1.7], ['D+', 1.3], ['D', 1.0], ['F', 0]] :
        scale === 5 ?
            [['A', 5.0], ['B', 4.0], ['C', 3.0], ['D', 2.0], ['E', 1.0], ['F', 0]] :
            [['O', 10], ['A+', 9], ['A', 8], ['B+', 7], ['B', 6], ['C', 5], ['P', 4], ['F', 0]];

    $$('.course-grade').forEach(sel => {
        const current = sel.value;
        sel.innerHTML = '<option value="">Grade</option>' +
            grades.map(([letter, point]) => `<option value="${point}">${letter} (${point})</option>`).join('');
        sel.value = current;
    });
}

$('#gpaScale').addEventListener('change', populateGrades);
populateGrades();

$('#addCourse').addEventListener('click', () => {
    const row = document.createElement('div');
    row.className = 'course-row';
    row.innerHTML = `
        <input type="text" class="course-name" placeholder="Course name">
        <select class="course-grade"><option value="">Grade</option></select>
        <input type="number" class="course-credit" placeholder="Credits" min="0" step="0.5">
        <button class="remove-course">×</button>
    `;
    $('#courseList').appendChild(row);
    populateGrades();
    row.querySelector('.remove-course').addEventListener('click', () => row.remove());
});

$$('.remove-course').forEach(btn => {
    btn.addEventListener('click', (e) => {
        if ($$('.course-row').length > 1) {
            e.target.closest('.course-row').remove();
        }
    });
});

$('#calcGpa').addEventListener('click', () => {
    const rows = $$('.course-row');
    let totalPoints = 0;
    let totalCredits = 0;
    let valid = true;

    rows.forEach(row => {
        const grade = parseFloat(row.querySelector('.course-grade').value);
        const credit = parseFloat(row.querySelector('.course-credit').value);
        if (isNaN(grade) || isNaN(credit) || credit <= 0) {
            valid = false;
            return;
        }
        totalPoints += grade * credit;
        totalCredits += credit;
    });

    if (!valid || totalCredits === 0) {
        showToast('Enter valid grades and credits for all courses', true);
        return;
    }

    const gpa = (totalPoints / totalCredits).toFixed(2);
    const scale = $('#gpaScale').value;

    const result = `
        <div class="result-content">
            <h3>${gpa} / ${scale}.0</h3>
            <p>Total Credits: ${totalCredits}</p>
            <p>Total Grade Points: ${totalPoints.toFixed(2)}</p>
            <p>Courses: ${rows.length}</p>
        </div>
    `;
    $('#gpaResult').innerHTML = result;
    History.add('GPA', `${rows.length} courses, ${totalCredits} credits`, gpa + '/' + scale);
});

const today = new Date().toISOString().split('T')[0];
$('#ageAtDate').value = today;
$('#dateFrom').value = today;
$('#dateTo').value = today;

stdUpdateDisplay();
sciUpdate();