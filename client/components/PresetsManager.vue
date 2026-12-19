<template>
  <div class="lb-card">
    <div class="lb-toolbar">
      <div>
        <h2 class="lb-card-title" style="margin: 0">预设方案</h2>
        <span class="lb-hint">只有点「应用」的预设才会生效；「启用/停用」只是标记，不决定注入</span>
      </div>
      <div class="lb-toolbar-group">
        <input
          ref="fileInput"
          type="file"
          accept=".json,application/json"
          style="display: none"
          @change="onImport"
        />
        <button class="lb-btn" @click="fileInput?.click()">导入</button>
        <button class="lb-btn" @click="api.downloadPresets().catch(showError)">导出</button>
        <button class="lb-btn" @click="api.downloadAll().catch(showError)">导出全部数据</button>
        <button class="lb-btn" @click="dedupe">预设去重</button>
        <button class="lb-btn lb-btn-text lb-btn-danger" @click="clearAll">清空全部预设</button>
        <button class="lb-btn lb-btn-primary" @click="openCreate">新建预设</button>
      </div>
    </div>

    <p v-if="error" class="lb-error-text" style="margin-top: 0">{{ error }}</p>

    <div v-if="loading" class="lb-empty">正在加载预设数据...</div>

    <div v-else-if="!presets.length" class="lb-empty">暂无预设，点击“新建预设”开始配置</div>

    <div v-else class="lb-table-wrap">
      <table class="lb-table">
        <thead>
          <tr>
            <th class="lb-th">名称</th>
            <th class="lb-th">描述</th>
            <th class="lb-th">绑定世界书</th>
            <th class="lb-th">状态</th>
            <th class="lb-th">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="preset in presets" :key="preset.id" class="lb-tr">
            <td class="lb-td">
              <strong>{{ preset.name }}</strong>
              <span v-if="activeId === preset.id" class="lb-tag lb-tag-success" style="margin-left: 8px">当前生效</span>
            </td>
            <td class="lb-td"><span class="lb-cell-content">{{ preset.description || '—' }}</span></td>
            <td class="lb-td">
              {{ preset.worldInfo.length }} 条
              <span v-if="preset.boundRegex?.length" class="lb-hint" style="display: block">捆绑正则 {{ preset.boundRegex.length }} 条（仅记录）</span>
            </td>
            <td class="lb-td">
              <label class="lb-checkbox">
                <input type="checkbox" :checked="preset.enabled" @change="toggle(preset)" />
                {{ preset.enabled ? '启用' : '停用' }}
              </label>
            </td>
            <td class="lb-td">
              <div class="lb-row-actions">
                <button class="lb-btn lb-btn-text" :disabled="activeId === preset.id" @click="apply(preset)">应用</button>
                <button class="lb-btn lb-btn-text" @click="openEdit(preset)">编辑</button>
                <button class="lb-btn lb-btn-text lb-btn-danger" @click="remove(preset)">删除</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="activeId" class="lb-toolbar" style="margin: 16px 0 0">
      <span class="lb-hint">应用预设后仅注入该预设绑定的世界书；清除后恢复注入全部已启用条目</span>
      <button class="lb-btn" @click="clearActive">清除当前预设</button>
    </div>

    <Teleport to="body">
      <div v-if="showModal" class="lb-modal-overlay" @click.self="showModal = false">
        <div class="lb-page">
          <div class="lb-modal">
            <div class="lb-modal-header">
              <span class="lb-modal-title">{{ editing ? '编辑预设' : '新建预设' }}</span>
              <button class="lb-btn lb-btn-text" @click="showModal = false">关闭</button>
            </div>
            <div class="lb-modal-body">
              <div class="lb-form-grid">
                <div class="lb-form-item">
                  <label class="lb-label lb-label-required">预设名称</label>
                  <input v-model="form.name" class="lb-input" placeholder="例如：猫娘世界" />
                </div>
                <div class="lb-form-item">
                  <label class="lb-label">描述</label>
                  <input v-model="form.description" class="lb-input" placeholder="用途说明，可留空" />
                </div>
                <div class="lb-form-item lb-form-item-full">
                  <label class="lb-label">常驻正文</label>
                  <textarea v-model="form.content" class="lb-textarea" rows="5" placeholder="应用该预设后始终注入的设定正文"></textarea>
                  <span class="lb-hint">会作为常驻世界书注入到角色定义前</span>
                </div>
                <div class="lb-form-item lb-form-item-full">
                  <label class="lb-label">作者注记</label>
                  <textarea v-model="form.authorsNote" class="lb-textarea" rows="3" placeholder="注入到 ChatLuna authors_note 管线的内容"></textarea>
                </div>
                <div class="lb-form-item lb-form-item-full">
                  <label class="lb-label">绑定世界书</label>
                  <div class="lb-checkbox-list">
                    <label v-for="entry in worldInfo" :key="entry.id" class="lb-checkbox">
                      <input type="checkbox" :value="entry.id" v-model="form.worldInfo" />
                      {{ entry.comment || entry.keys.join('、') || '常驻条目' }} — {{ entry.content.slice(0, 32) }}
                    </label>
                    <span v-if="!worldInfo.length" class="lb-hint">暂无世界书条目</span>
                  </div>
                </div>
              </div>
              <p v-if="formError" class="lb-error-text">{{ formError }}</p>
            </div>
            <div class="lb-modal-footer">
              <button class="lb-btn" @click="showModal = false">取消</button>
              <button class="lb-btn lb-btn-primary" :disabled="saving" @click="save">
                {{ saving ? '保存中...' : '保存' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, type Preset, type WorldInfo } from '../api'

const emit = defineEmits(['change'])
const fileInput = ref<HTMLInputElement | null>(null)
const presets = ref<Preset[]>([])
const worldInfo = ref<WorldInfo[]>([])
const activeId = ref('')
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const formError = ref('')
const showModal = ref(false)
const editing = ref<Preset | null>(null)

const form = ref({
  name: '',
  description: '',
  content: '',
  authorsNote: '',
  worldInfo: [] as string[],
  enabled: true,
})

function showError(err: any): void {
  error.value = err?.message ?? String(err)
}

async function load(): Promise<void> {
  loading.value = true
  try {
    const [presetData, worldData, status] = await Promise.all([
      api.getPresets(),
      api.getWorldInfo(),
      api.getStatus(),
    ])
    presets.value = presetData
    worldInfo.value = worldData
    activeId.value = status.activePreset?.id ?? ''
  } catch (err) {
    showError(err)
  } finally {
    loading.value = false
  }
}

function openCreate(): void {
  editing.value = null
  formError.value = ''
  form.value = {
    name: '',
    description: '',
    content: '',
    authorsNote: '',
    worldInfo: [],
    enabled: true,
  }
  showModal.value = true
}

function openEdit(preset: Preset): void {
  editing.value = preset
  formError.value = ''
  form.value = {
    name: preset.name,
    description: preset.description,
    content: preset.content,
    authorsNote: preset.authorsNote,
    worldInfo: [...preset.worldInfo],
    enabled: preset.enabled,
  }
  showModal.value = true
}

async function save(): Promise<void> {
  if (!form.value.name.trim()) {
    formError.value = '请填写预设名称'
    return
  }
  saving.value = true
  error.value = ''
  try {
    const payload = { ...form.value, name: form.value.name.trim() }
    if (editing.value) await api.updatePreset(editing.value.id, payload)
    else await api.createPreset(payload)
    showModal.value = false
    await load()
    emit('change')
  } catch (err) {
    formError.value = err instanceof Error ? err.message : String(err)
  } finally {
    saving.value = false
  }
}

async function toggle(preset: Preset): Promise<void> {
  try {
    await api.updatePreset(preset.id, { enabled: !preset.enabled })
  } catch (err) {
    showError(err)
    await load()
  }
}

async function apply(preset: Preset): Promise<void> {
  if (!window.confirm(`应用预设「${preset.name}」？之后仅注入该预设绑定的世界书。`)) return
  try {
    await api.applyPreset(preset.id)
    await load()
    emit('change')
  } catch (err) {
    showError(err)
  }
}

async function clearActive(): Promise<void> {
  try {
    await api.clearActivePreset()
    await load()
    emit('change')
  } catch (err) {
    showError(err)
  }
}

async function remove(preset: Preset): Promise<void> {
  if (!window.confirm(`删除预设「${preset.name}」？`)) return
  try {
    await api.deletePreset(preset.id)
    await load()
    emit('change')
  } catch (err) {
    showError(err)
  }
}

async function dedupe(): Promise<void> {
  if (!window.confirm('删除内容完全相同的重复预设（名称、正文、作者注记、绑定世界书都一样），只保留最新的一条？')) return
  try {
    const result = await api.dedupePresets()
    window.alert(`已删除 ${result.removed} 条重复预设，现有 ${result.kept} 条`)
    await load()
    emit('change')
  } catch (err) {
    showError(err)
  }
}

async function clearAll(): Promise<void> {
  if (!window.confirm('确定清空全部预设吗？当前应用中的预设也会被取消。世界书条目不受影响，建议先点「导出全部数据」备份。')) return
  try {
    const result = await api.clearPresets()
    window.alert(`已清空 ${result.count} 条预设`)
    await load()
    emit('change')
  } catch (err) {
    showError(err)
  }
}

async function onImport(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  error.value = ''
  try {
    const result = await api.importFile(file)
    window.alert(result.message)
    await load()
    emit('change')
  } catch (err) {
    showError(err)
  } finally {
    input.value = ''
  }
}

onMounted(load)
</script>
