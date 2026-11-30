let weeklyMode = 'total';
let weeklyReport;

function weeklyOptions(id, entries, preferred) {
 const select = $(id);
 select.replaceChildren(...entries.map(([value, label]) => new Option(label, value)));
 if (entries.some(([value]) => value === preferred)) select.value = preferred;
 return select.value;
}

function calendarWeeks(month, rows) {
 const [year, monthNumber] = month.split('-').map(Number);
 const last = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
 const days = dailyRows(rows);
 const weeks = [];
 let start = month + '-01';
 while (start <= last) {
  const weekday = new Date(start + 'T00:00:00Z').getUTCDay();
  const sunday = addDays(start, (7 - weekday) % 7);
  const end = sunday < last ? sunday : last;
  const inWeek = days.filter(day => day.date >= start && day.date <= end);
  const stats = weeklyMode === 'average' ? averageDaily(inWeek) : sumRows(inWeek.map(day => day.values));
  const number = weeks.length + 1;
  const range = longDate(start).slice(0, 5) + ' – ' + longDate(end).slice(0, 5);
  weeks.push({start, number, range, count: inWeek.length, stats: inWeek.length ? stats : null});
  start = addDays(end, 1);
 }
 return weeks;
}

function weeklyPair(weeks, changed) {
 const available = weeks.filter(week => week.count);
 let base = available.find(week => week.start === $('weeklyBase').value);
 let compared = available.find(week => week.start === $('weeklyCompared').value);
 if (base && base === compared) {
  // Ao escolher a semana do outro campo, inverte o par.
  if (changed === 'weeklyBase') compared = available.find(week => week.start === weeklyReport?.base?.start);
  else base = available.find(week => week.start === weeklyReport?.compared?.start);
 }
 if (available.length < 2) {
  base = null;
  compared = available[0];
 } else {
  compared ??= available.filter(week => week !== base).at(-1);
  base ??= available.filter(week => week !== compared).at(-1);
 }
 const options = available.map(week => [week.start, 'Semana ' + week.number + ' · ' + week.range]);
 weeklyOptions('weeklyBase', base ? options : [['', 'Sem outra semana com dados']], base?.start);
 weeklyOptions('weeklyCompared', options, compared?.start);
 $('weeklyBase').disabled = available.length < 2;
 $('weeklyCompared').disabled = available.length < 2;
 return {base, compared};
}

// Quando o denominador é zero, distingue uma taxa indefinida de uma taxa real de 0%.
const weeklyDenominators = {
 spin: 'mailing', hitrate: 'tentativas', taxaCpc: 'atendidas', taxaVoiceMailAtendidas: 'atendidas',
 taxaVoiceMailCpc: 'cpc', conversao: 'cpcLiquido', eficiencia: 'mailing',
 taxaHangup: 'atendidas', taxaHangupTentativas: 'tentativas'
};
function weeklyValue(week, key) {
 const stats = week?.stats;
 const denominator = key.endsWith('Logado') ? 'logados' : weeklyDenominators[key];
 return stats && (!denominator || stats[denominator] > 0) ? stats[key] : null;
}

function weeklyDelta(base, compared, key) {
 const a = weeklyValue(base, key), b = weeklyValue(compared, key);
 const points = isPct(key);
 if (a === null || b === null || (!points && a === 0)) return {text: '—', css: ''};
 const difference = points ? b - a : 100 * (b - a) / Math.abs(a);
 const invert = ['hangup', 'taxaHangup', 'taxaHangupTentativas'].includes(key);
 const favorable = invert ? difference < 0 : difference > 0;
 const css = difference === 0 ? '' : favorable ? 'pos' : 'neg';
 const text = (difference > 0 ? '+' : '') + nfmt(difference, points ? 2 : 1) + (points ? ' p.p.' : '%');
 return {text, css};
}

function weeklyDaysLabel(week) {
 if (!week?.count) return 'Sem dados';
 return week.count + (week.count === 1 ? ' dia com dados' : ' dias com dados');
}

function weeklyMetricLabel(metric) {
 if (metric.key !== 'logados') return metric.label;
 return weeklyMode === 'total' ? 'Logados (agentes-dia)' : 'Logados / dia';
}

function renderWeeklyResults(report) {
 const {month, agent, campaignLabel, weeks, base, compared} = report;
 const weekName = week => week ? 'Semana ' + week.number : 'Sem base';
 const comparison = base ? weekName(compared) + ' vs. ' + weekName(base) : weekName(compared);
 $('heroScope').textContent = weeklyMode === 'total' ? 'Total da semana' : 'Média dia';
 $('rangeLabel').textContent = agent + ' · ' + monthLabel(month) + ' · ' + comparison;
 $('weeklyCoverage').textContent = base
  ? weekName(base) + ' · ' + weeklyDaysLabel(base) + '  /  ' + weekName(compared) + ' · ' + weeklyDaysLabel(compared)
  : 'Somente uma semana com dados para esta seleção.';
 $('weeklyTableNote').textContent = agent + ' · ' + campaignLabel + ' · ' + monthLabel(month) + ' · ' +
  (weeklyMode === 'total' ? 'Totais semanais. Taxas calculadas sobre os volumes da semana.'
   : 'Média dia por indicador, considerando os dias com volume positivo. Taxas calculadas sobre os volumes médios.');

 const cards = [['acordo', 'Acordos'], ['cpcLiquido', 'CPC Líquido'], ['hitrate', 'Hit Rate'], ['conversao', 'Conversão']];
 $('weeklyCards').innerHTML = cards.map(([key, label]) => {
  const delta = weeklyDelta(base, compared, key);
  const color = delta.css === 'pos' ? 'positive' : delta.css === 'neg' ? 'negative' : 'neutral';
  const values = [base, compared].map(week => '<div><small>' + weekName(week) + '</small>' +
   '<strong class="daily-value">' + fmt(weeklyValue(week, key), key, weeklyMode) + '</strong></div>').join('');
  return '<article class="daily-summary-card ' + agent.toLowerCase() + '"><div class="weekly-card-head"><h3>' +
   label + '</h3><span class="assist-kpi-delta ' + color + '">' + delta.text +
   '</span></div><div class="weekly-values">' + values + '</div></article>';
 }).join('');

 const columnClass = week => week === base ? 'week-base' : week === compared ? 'week-compared' : '';
 const deltaLabel = base ? 'S' + compared.number + ' vs. S' + base.number : 'Sem base';
 $('weeklyHead').innerHTML = '<tr><th scope="col">Indicador</th>' + weeks.map(week =>
  '<th scope="col" class="' + columnClass(week) + '">' + weekName(week) + '<small>' + week.range +
  '</small><small>' + weeklyDaysLabel(week) + '</small></th>').join('') +
  '<th scope="col">Variação<small>' + deltaLabel + '</small></th></tr>';
 const groups = {volume: 'Volumes e equipe', rate: 'Taxas e conversão', productivity: 'Produtividade por agente'};
 let group;
 $('weeklyBody').innerHTML = dailyMetrics.map(metric => {
  let heading = '';
  if (group !== metric.group) {
   group = metric.group;
   heading = '<tr class="assist-section-row"><td colspan="' + (weeks.length + 2) + '">' + groups[group] + '</td></tr>';
  }
  const delta = weeklyDelta(base, compared, metric.key);
  const cells = weeks.map(week => '<td class="' + columnClass(week) + '">' +
   fmt(weeklyValue(week, metric.key), metric.key, weeklyMode) + '</td>').join('');
  return heading + '<tr><th scope="row">' + esc(weeklyMetricLabel(metric)) + '</th>' + cells +
   '<td class="assist-cell-delta ' + delta.css + '">' + delta.text + '</td></tr>';
 }).join('');
}

function renderWeekly(changed) {
 if (!$('weeklyMonth').options.length) {
  const months = [...new Set(state.rows.map(row => row.data.slice(0, 7)))].sort().reverse();
  weeklyOptions('weeklyMonth', months.map(month => [month, monthLabel(month)]), months[0]);
 }
 const month = $('weeklyMonth').value;
 const monthRows = state.rows.filter(row => row.data.startsWith(month));
 const agents = new Set(monthRows.map(row => row.agente));
 const choices = [['ADA', 'ADA · IA'], ['AD', 'AD · Humano']].filter(([id]) => agents.has(id));
 const agent = weeklyOptions('weeklyAgent', choices, $('weeklyAgent').value);
 const agentRows = monthRows.filter(row => row.agente === agent);
 const ids = new Set(agentRows.map(row => row.campaign_id));
 const campaigns = state.campaigns[agent].filter(([id]) => ids.has(id)).map(([id, name]) => [String(id), name]);
 const campaign = weeklyOptions('weeklyCampaign', [['', 'Todas as campanhas'], ...campaigns], $('weeklyCampaign').value);
 const rows = campaign ? agentRows.filter(row => String(row.campaign_id) === campaign) : agentRows;
 const weeks = calendarWeeks(month, rows);
 weeklyReport = {month, agent, campaign, campaignLabel: $('weeklyCampaign').selectedOptions[0].text,
  weeks, ...weeklyPair(weeks, changed)};
 renderWeeklyResults(weeklyReport);
}

function bindWeekly() {
 for (const id of ['weeklyMonth', 'weeklyAgent', 'weeklyCampaign', 'weeklyBase', 'weeklyCompared']) {
  $(id).addEventListener('change', () => renderWeekly(id));
 }
 const buttons = document.querySelectorAll('[data-week-mode]');
 for (const button of buttons) button.addEventListener('click', () => {
  weeklyMode = button.dataset.weekMode;
  for (const item of buttons) {
   item.classList.toggle('active', item === button);
   item.setAttribute('aria-pressed', String(item === button));
  }
  renderWeekly();
 });
}

function downloadWeeklyCSV() {
 const {month, agent, campaign, campaignLabel, weeks, base, compared} = weeklyReport;
 const scope = [month, agent, campaignLabel, weeklyMode === 'total' ? 'Total' : 'Média dia'];
 const weekLabels = weeks.map(week => 'S' + week.number + ' (' + week.range + ')');
 const deltaLabel = base ? 'Variação S' + compared.number + ' vs. S' + base.number : 'Variação';
 const lines = [['Mês', 'Tecnologia', 'Campanha', 'Modo', 'Indicador', ...weekLabels, deltaLabel],
  [...scope, 'Dias com dados', ...weeks.map(week => week.count), '']];
 for (const metric of dailyMetrics) {
  const values = weeks.map(week => fmt(weeklyValue(week, metric.key), metric.key, weeklyMode));
  lines.push([...scope, weeklyMetricLabel(metric), ...values, weeklyDelta(base, compared, metric.key).text]);
 }
 saveCSV(lines, 'energisa_semanal_' + month + '_' + agent + '_' + (campaign || 'todas') + '.csv');
}
