<template>
  <div class="lb-card">
    <h2 class="lb-card-title">运行设置</h2>

    <div v-if="loading" class="lb-empty">正在加载配置...</div>

    <template v-else>
      <div class="lb-setting-row">
        <div class="lb-setting-info">
          <span class="lb-setting-name">启用插件</span>
          <span class="lb-hint">关闭后不再向 ChatLuna 注入任何世界书内容</span>
        </div>
        <div class="lb-setting-control">
          <label class="lb-checkbox"><input v-model="form.enabled" type="checkbox" />启用</label>
        </div>
      </div>

      <div class="lb-setting-row">
        <div class="lb-setting-info">
          <span class="lb-setting-name">注入世界书</span>
          <span class="lb-hint">通过 ChatLuna 原生 lore_books 管线注入，支持 token 限制与插入位置</span>
        </div>
        <div class="lb-setting-control">
          <label class="lb-checkbox"><input v-model="form.injectLoreBooks" type="checkbox" />注入</label>
        </div>
      </div>

      <div class="lb-setting-row">
        <div class="lb-setting-info">
          <span class="lb-setting-name">注入作者注记</span>
          <span class="lb-hint">将当前预设中的作者注记交给 ChatLuna authors_note 管线处理</span>
        </div>
        <div class="lb-setting-control">
          <label class="lb-checkbox"><input v-model="form.injectAuthorsNote" type="checkbox" />注入</label>
        </div>
      </div>

      <div class="lb-setting-row">
        <div class="lb-setting-info">
          <span class="lb-setting-name">character 世界书桥接</span>
          <span class="lb-hint">给 chatluna-character 伪装插件注册 &#123;lorebook()&#125; / &#123;world_info()&#125; 等模板函数；需在 character 预设的 input 或 system 里写占位符才会生效</span>
        </div>
        <div class="lb-setting-control">
          <label class="lb-checkbox"><input v-model="form.characterBridge" type="checkbox" />启用</label>
        </div>
      </div>

      <div class="lb-setting-row">
        <div class="lb-setting-info">
          <span class="lb-setting-name">关键词扫描深度</span>
          <span class="lb-hint">注入前检查最近多少条历史消息；0 表示全部历史</span>
        </div>
        <div class="lb-setting-control">
          <input v-model.number="form.scanDepth" class="lb-input" type="number" min="0" />
        </div>
      </div>

      <div class="lb-setting-row">
        <div class="lb-setting-info">
          <span class="lb-setting-name">嵌套触发</span>
          <span class="lb-hint">命中的世界书内容里若包含其他关键词，可继续触发下一条</span>
        </div>
        <div class="lb-setting-control">
          <label class="lb-checkbox"><input v-model="form.recursiveScan" type="checkbox" />允许</label>
        </div>
      </div>

      <div class="lb-setting-row">
        <div class="lb-setting-info">
          <span class="lb-setting-name">最大嵌套层数</span>
          <span class="lb-hint">防止嵌套关键词造成无限循环</span>
        </div>
        <div class="lb-setting-control">
          <input v-model.number="form.maxRecursionDepth" class="lb-input" type="number" min="0" max="8" />
        </div>
      </div>

      <div class="lb-setting-row">
        <div class="lb-setting-info">
          <span class="lb-setting-name">完整词匹配</span>
          <span class="lb-hint">仅当关键词前后不是字母、数字或下划线时命中</span>
        </div>
        <div class="lb-setting-control">
          <label class="lb-checkbox"><input v-model="form.matchWholeWord" type="checkbox" />启用</label>
        </div>
      </div>

      <div class="lb-setting-row">
        <div class="lb-setting-info">
          <span class="lb-setting-name">OneBot 正文清洗</span>
          <span class="lb-hint">注入前剥离 Markdown、HTML、CQ 码、&#123;&#123;宏&#125;&#125; 等 QQ 不支持的标记，只保留纯文字正文</span>
        </div>
        <div class="lb-setting-control">
          <label class="lb-checkbox"><input v-model="form.sanitizeForOneBot" type="checkbox" />清洗</label>
        </div>
      </div>

      <div class="lb-setting-row">
        <div class="lb-setting-info">
          <span class="lb-setting-name">输出日志</span>
          <span class="lb-hint">normal 每轮结果 / verbose 全链路细节，日志前缀 [lorebook]；也可用 /lorebook/diagnose 查看快照</span>
        </div>
        <div class="lb-setting-control">
          <select v-model="form.logLevel" class="lb-select">
            <option value="quiet">静默 (quiet)</option>
            <option value="normal">常规 (normal)</option>
            <option value="verbose">详细 (verbose)</option>
          </select>
        </div>
      </div>

      <div class="lb-setting-row">
        <div class="lb-setting-info">
          <span class="lb-setting-name">调试日志</span>
          <span class="lb-hint">在 Koishi 日志中额外输出命中条目名</span>
        </div>
        <div class="lb-setting-control">
          <label class="lb-checkbox"><input v-model="form.debug" type="checkbox" />开启</label>
        </div>
      </div>

      <div class="lb-setting-row">
        <div class="lb-setting-info">
          <span class="lb-setting-name">运行状态</span>
          <span class="lb-hint lb-mono">{{ status?.dataFile || '—' }}</span>
        </div>
        <div class="lb-setting-control">
          <span class="lb-tag" :class="status?.chatlunaReady ? 'lb-tag-success' : 'lb-tag-error'">
            {{ status?.chatlunaReady ? 'ChatLuna 已就绪' : 'ChatLuna 未就绪' }}
          </span>
        </div>
      </div>

      <div class="lb-setting-row">
        <div class="lb-setting-info">
          <span class="lb-setting-name">character 桥接</span>
          <span class="lb-hint lb-mono">&#123;lorebook()&#125; · &#123;world_info()&#125; · &#123;lorebook_preset()&#125; · &#123;lorebook_authors_note()&#125;</span>
        </div>
        <div class="lb-setting-control">
          <span class="lb-tag" :class="form.characterBridge ? 'lb-tag-success' : 'lb-tag-error'">
            {{ form.characterBridge ? '函数已注册' : '已关闭' }}
          </span>
        </div>
      </div>

      <div class="lb-setting-row">
        <div class="lb-setting-info">
          <span class="lb-setting-name">生效情况</span>
          <span class="lb-hint">看插件有没有被触发、有没有真的注入内容</span>
        </div>
        <div class="lb-setting-control lb-diagnostics">
          <div v-if="status?.runtime">
            <span class="lb-hint">版本 {{ status.runtime.version }} · 日志 {{ status.logLevel || 'normal' }}</span>
            <span class="lb-hint">对话 {{ status.runtime.chatCount }} 次（{{ status.runtime.lastChatAgo }}） · 注入 {{ status.runtime.injectionCount }} 次（{{ status.runtime.lastInjectionAgo }}）</span>
            <span v-if="status.runtime.chatCount === 0" class="lb-hint" :style="'color: var(--lb-error)'">before-chat 从未触发：多半是加载了旧版或别名残包</span>
            <span v-if="status.runtime.lastSkipReason" class="lb-hint" :style="'color: var(--lb-warn, var(--lb-error))'">最近跳过：{{ status.runtime.lastSkipReason }}</span>
            <span v-if="status.runtime.lastError" class="lb-hint" :style="'color: var(--lb-error)'">最近异常：{{ status.runtime.lastError }}</span>
          </div>
          <span v-else class="lb-hint">暂无运行时数据</span>
        </div>
      </div>

      <p v-if="message" class="lb-hint" :style="error ? 'color: var(--lb-error)' : ''">{{ message }}</p>

      <div class="lb-toolbar" style="margin: 24px 0 0">
        <button class="lb-btn" @click="load">重新读取</button>
        <button class="lb-btn lb-btn-primary" :disabled="saving" @click="save">
          {{ saving ? '保存中...' : '保存设置' }}
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, type LogLevel, type PluginConfig, type PluginStatus } from '../api'

defineProps<{ status: PluginStatus | null }>()
const emit = defineEmits(['change'])

const loading = ref(true)
const saving = ref(false)
const error = ref(false)
const message = ref('')

const form = ref<PluginConfig>({
  enabled: true,
  dataFile: '',
  injectLoreBooks: true,
  injectAuthorsNote: true,
  characterBridge: true,
  scanDepth: 12,
  recursiveScan: false,
  maxRecursionDepth: 2,
  matchWholeWord: false,
  sanitizeForOneBot: true,
  logLevel: 'normal' as LogLevel,
  debug: false,
})

async function load(): Promise<void> {
  loading.value = true
  try {
    Object.assign(form.value, await api.getConfig())
  } catch (err) {
    error.value = true
    message.value = err instanceof Error ? err.message : String(err)
  } finally {
    loading.value = false
  }
}

async function save(): Promise<void> {
  saving.value = true
  error.value = false
  message.value = ''
  try {
    await api.setConfig(form.value)
    message.value = '设置已保存'
    emit('change')
  } catch (err) {
    error.value = true
    message.value = err instanceof Error ? err.message : String(err)
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>
