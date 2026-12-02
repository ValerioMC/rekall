const sampleTasks = [
  { code: 'RV-245', title: 'Edit task', status: 'In progress', tag: 'Frontend', done: 0, steps: 0, updated: 'Now', notes: 1, description: 'Expose task editing from the task page and the project task list. Add row actions for editing and deleting, and give the leading arrow a direct path into the task.' },
  { code: 'RV-244', title: 'Page reference', status: 'Done', tag: 'Documentation', done: 4, steps: 4, updated: '2h', notes: 0, description: 'Make project pages available as references while writing a task description.' },
  { code: 'RV-243', title: 'Redesign of perception', status: 'Done', tag: 'Design', done: 3, steps: 3, updated: '4h', notes: 2, description: 'Review the hierarchy of the project overview and give the current work a clearer place.' },
  { code: 'RV-242', title: 'Top bar right and usage meters', status: 'Done', tag: 'Frontend', done: 2, steps: 2, updated: '9h', notes: 0, description: 'Keep provider usage, the run queue and review within reach from the console header.' },
  { code: 'RV-238', title: 'Task list density', status: 'To do', tag: 'Frontend', done: 0, steps: 0, updated: '1d', notes: 0, description: 'Review the spacing of the comfortable and compact table layouts.' },
  { code: 'RV-230', title: 'Epic screen', status: 'Done', tag: 'Design', done: 4, steps: 4, updated: '2d', notes: 1, description: 'Show the tasks that belong to an epic and their progress together.' },
  { code: 'RV-226', title: 'Update showcase website', status: 'In progress', awaitingReview: true, tag: 'Design', done: 0, steps: 5, updated: '3d', notes: 1, description: 'Update the project showcase to reflect the current console.' }
]

const statusStyles = { Backlog: '', 'To do': '', 'In progress': 'progress', Blocked: 'blocked', Done: 'done' }
const byId = (id) => document.getElementById(id)
const projectView = byId('project-view')
const taskView = byId('task-view')
const listTab = byId('list-tab')
const taskTab = byId('task-tab')
const rows = byId('task-rows')
const preview = byId('preview')
const filter = byId('filter')
const editDialog = byId('edit-dialog')
const editForm = byId('edit-form')
const editName = byId('edit-name')
const editKind = byId('edit-kind')
const deleteDialog = byId('delete-dialog')
const notification = byId('notification')

let tasks = mockTasks()
let previewCode = tasks[0].code
let tabCode = tasks[0].code
let taskCode = null
let editCode = null
let deleteCode = null
let alertTimer

function mockTasks() {
  return sampleTasks.map((task) => ({ kind: 'Task', epic: 'None', ...task }))
}

function taskFor(code) {
  return tasks.find((task) => task.code === code)
}

function escaped(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
  return value.replace(/[&<>"']/g, (character) => entities[character])
}

function icon(name) {
  return '<svg aria-hidden="true"><use href="#' + name + '"/></svg>'
}

function iconButton(task, action, label, name, className = '') {
  const accessibleName = label + ' ' + task.code
  return '<button type="button" class="icon-button ' + className + '" data-action="' + action
    + '" data-code="' + task.code + '" title="' + accessibleName + '" aria-label="' + accessibleName + '">' + icon(name) + '</button>'
}

function statusPill(task) {
  if (task.awaitingReview && task.status === 'In progress') return '<span class="status review">Awaiting review</span>'
  return '<span class="status ' + statusStyles[task.status] + '">' + task.status + '</span>'
}

function planProgress(task) {
  if (task.steps === 0) return '<span class="updated-cell-text">No steps</span>'
  const completed = task.done / task.steps * 100
  return '<span class="plan-data"><span class="plan-track" aria-hidden="true"><span class="plan-fill '
    + statusStyles[task.status] + '" style="width:' + completed + '%"></span></span><code>' + task.done + '/' + task.steps + '</code></span>'
}

function taskRow(task) {
  const selected = task.code === previewCode
  const tag = task.tag === 'None' ? '' : '<span class="tag">' + icon('tag') + escaped(task.tag) + '</span>'
  return '<tr data-row="' + task.code + '"' + (selected ? ' class="selected"' : '') + '>'
    + '<td>' + iconButton(task, 'open', 'Open task', 'chevron', 'open-row') + '</td>'
    + '<td><code class="code-cell"><span class="state-dot ' + statusStyles[task.status] + '" aria-hidden="true"></span>' + task.code + '</code></td>'
    + '<td><button class="row-title" type="button" data-action="open" data-code="' + task.code + '" title="Open ' + escaped(task.title) + '">' + escaped(task.title) + '</button></td>'
    + '<td class="tag-cell">' + tag + '</td><td>' + statusPill(task) + '</td>'
    + '<td class="plan-cell">' + planProgress(task) + '</td><td class="updated-cell"><code>' + task.updated + '</code></td>'
    + '<td><div class="row-actions">' + iconButton(task, 'copy', 'Copy anchor for', 'copy')
    + iconButton(task, 'edit', 'Edit', 'edit') + iconButton(task, 'delete', 'Delete', 'delete', 'danger-quiet') + '</div></td></tr>'
}

function matchingTasks() {
  const query = filter.value.trim().toLowerCase()
  return tasks.filter((task) => (task.code + ' ' + task.title).toLowerCase().includes(query))
}

function renderList() {
  const visible = matchingTasks()
  if (!visible.some((task) => task.code === previewCode)) previewCode = visible[0]?.code ?? null
  const empty = filter.value.trim() ? 'No tasks match your search.' : 'No tasks in this project.'
  rows.innerHTML = visible.map(taskRow).join('') || '<tr class="empty-row"><td colspan="8">' + empty + '</td></tr>'
  for (const id of ['tab-count', 'project-count', 'filter-count']) byId(id).textContent = tasks.length
  byId('result-count').textContent = visible.length + ' of ' + tasks.length + ' tasks'
  renderPreview()
}

function anchorGroup(task, className) {
  return '<div class="' + className + '"><code class="anchor">/rk task:' + task.code + '</code>'
    + iconButton(task, 'copy', 'Copy anchor for', 'copy') + '</div>'
}

function renderPreview() {
  const task = taskFor(previewCode)
  if (!task) {
    preview.innerHTML = '<p class="preview-empty">No task to preview.</p>'
    return
  }
  const plan = task.steps ? task.done + ' of ' + task.steps + ' steps done' : 'No steps'
  preview.innerHTML = statusPill(task) + '<h2>' + escaped(task.title) + '</h2>'
    + '<dl><dt>Tag</dt><dd>' + escaped(task.tag) + '</dd><dt>Plan</dt><dd>' + plan
    + '</dd><dt>Epic</dt><dd>' + escaped(task.epic) + '</dd><dt>Notes</dt><dd>' + task.notes + '</dd></dl>'
    + anchorGroup(task, 'preview-anchor') + '<p class="preview-copy">' + escaped(task.description) + '</p>'
    + '<div class="preview-footer"><button type="button" class="secondary" data-action="open" data-code="' + task.code + '">Open task'
    + icon('chevron') + '</button></div>'
}

function selectPreview(code) {
  previewCode = code
  for (const row of rows.querySelectorAll('[data-row]')) {
    const selected = row.dataset.row === previewCode
    row.classList.toggle('selected', selected)
  }
  renderPreview()
}

function updateTabs() {
  const task = taskFor(tabCode)
  taskTab.hidden = !task
  taskTab.dataset.code = tabCode ?? ''
  if (task) {
    byId('tab-code').textContent = task.code
    byId('tab-title').textContent = task.title
  }
  for (const tab of [listTab, taskTab]) {
    const current = tab === (taskCode ? taskTab : listTab)
    tab.classList.toggle('current', current)
    if (current) tab.setAttribute('aria-current', 'page')
    else tab.removeAttribute('aria-current')
  }
}

function renderTask() {
  const task = taskFor(taskCode)
  if (!task) return
  byId('page-title').textContent = '[' + task.code + '] ' + task.title
  byId('page-description').innerHTML = '<p>' + escaped(task.description) + '</p>'
  byId('page-tag').textContent = task.tag
  byId('task-properties').innerHTML = statusPill(task) + anchorGroup(task, 'page-anchor')
  byId('page-edit').dataset.code = task.code
  byId('page-delete').dataset.code = task.code
}

function showTask(code) {
  taskCode = code
  tabCode = code
  previewCode = code
  updateTabs()
  renderTask()
  byId('command-anchor').textContent = 'task:' + code
  projectView.hidden = true
  taskView.hidden = false
  byId('page-title').setAttribute('tabindex', '-1')
  byId('page-title').focus()
  window.scrollTo(0, 0)
}

function showList() {
  taskCode = null
  updateTabs()
  renderList()
  byId('command-anchor').textContent = 'project:rekall-vrust'
  taskView.hidden = true
  projectView.hidden = false
  listTab.focus()
  window.scrollTo(0, 0)
}

function showMessage(message) {
  clearTimeout(alertTimer)
  notification.textContent = message
  if (message) alertTimer = setTimeout(() => { notification.textContent = '' }, 3400)
}

function syncEpicField() {
  byId('epic-field').hidden = editKind.value === 'Epic'
}

function showEdit(task) {
  editCode = task.code
  byId('edit-code').textContent = '/rk task:' + task.code
  editName.value = task.title
  byId('edit-status').value = task.status
  editKind.value = task.kind
  byId('edit-epic').value = task.epic
  byId('edit-tag').value = task.tag
  byId('title-error').hidden = true
  editName.removeAttribute('aria-invalid')
  syncEpicField()
  editDialog.showModal()
  editName.select()
}

function focusRowAction(action, code) {
  rows.querySelector('[data-action="' + action + '"][data-code="' + code + '"]')?.focus()
}

function saveTask(event) {
  event.preventDefault()
  const name = editName.value.trim()
  if (!name) {
    byId('title-error').hidden = false
    editName.setAttribute('aria-invalid', 'true')
    editName.focus()
    return
  }
  const task = taskFor(editCode)
  task.title = name
  task.status = byId('edit-status').value
  task.kind = editKind.value
  task.epic = task.kind === 'Task' ? byId('edit-epic').value : 'None'
  task.tag = byId('edit-tag').value
  task.updated = 'Now'
  editDialog.close()
  updateTabs()
  if (taskCode) renderTask()
  else {
    renderList()
    focusRowAction('edit', task.code)
  }
  showMessage('Saved changes to ' + task.code + '.')
}

function showDelete(task) {
  deleteCode = task.code
  byId('delete-heading').textContent = 'Delete ' + task.code + '?'
  byId('delete-name').textContent = task.title
  const impact = task.notes === 0 ? '' : task.notes === 1 ? ' and its note' : ' and its ' + task.notes + ' notes'
  byId('delete-impact').textContent = 'This permanently deletes the task' + impact + '.'
  deleteDialog.showModal()
}

function deleteTask(event) {
  event.preventDefault()
  const deleted = taskFor(deleteCode)
  const index = tasks.indexOf(deleted)
  tasks.splice(index, 1)
  const next = tasks[index] ?? tasks[index - 1]
  if (previewCode === deleted.code) previewCode = next?.code ?? null
  if (tabCode === deleted.code) tabCode = next?.code ?? null
  deleteDialog.close()
  if (taskCode === deleted.code) showList()
  else {
    updateTabs()
    renderList()
    if (previewCode) focusRowAction('open', previewCode)
    else filter.focus()
  }
  showMessage('Deleted ' + deleted.code + ' from the demo.')
}

async function copyAnchor(task) {
  try {
    await navigator.clipboard.writeText('/rk task:' + task.code)
    showMessage('Copied the anchor for ' + task.code + '.')
  } catch {
    showMessage('Copy the anchor from the task preview.')
  }
}

function resetDemo() {
  tasks = mockTasks()
  previewCode = tasks[0].code
  tabCode = tasks[0].code
  filter.value = ''
  showList()
  showMessage('')
}

function handleClick(event) {
  const button = event.target.closest('button[data-action]')
  if (!button) {
    const row = event.target.closest('[data-row]')
    if (row) selectPreview(row.dataset.row)
    return
  }
  const { action, code } = button.dataset
  const task = taskFor(code)
  switch (action) {
    case 'open': if (task) showTask(task.code); break
    case 'edit': if (task) showEdit(task); break
    case 'delete': if (task) showDelete(task); break
    case 'copy': if (task) void copyAnchor(task); break
    case 'list': showList(); break
    case 'reset': resetDemo(); break
    case 'close-edit': editDialog.close(); break
    case 'close-delete': deleteDialog.close(); break
  }
}

filter.addEventListener('input', renderList)
editKind.addEventListener('change', syncEpicField)
editName.addEventListener('input', () => {
  byId('title-error').hidden = true
  editName.removeAttribute('aria-invalid')
})
editForm.addEventListener('submit', saveTask)
byId('delete-form').addEventListener('submit', deleteTask)
document.addEventListener('click', handleClick)
renderList()
