<template>
  <div class="lb-page">
    <div class="lb-header">
      <div>
        <h1 class="lb-title">世界书与预设</h1>
        <p class="lb-subtitle">管理 ChatLuna 上下文注入条目与预设组合，数据按会话自动生效</p>
      </div>
      <span class="lb-tag" :class="statusTagClass">{{ statusText }}</span>
    </div>

    <div class="lb-kpi-grid">
      <div class="lb-kpi">
        <span class="lb-kpi-label">世界书条目</span>
        <span class="lb-kpi-value">{{ status?.stats?.totalWorldInfo ?? '-' }}</span>
      </div>
      <div class="lb-kpi">
        <span class="lb-kpi-label">已启用条目</span>
        <span class="lb-kpi-value">{{ status?.stats?.enabledWorldInfo ?? '-' }}</span>
      </div>
      <div class="lb-kpi">
        <span class="lb-kpi-label">预设方案</span>
        <span class="lb-kpi-value">{{ status?.stats?.totalPresets ?? '-' }}</span>
      </div>
      <div class="lb-kpi">
        <span class="lb-kpi-label">当前预设</span>
        <span class="lb-kpi-value" style="font-size: 16px">{{ status?.activePreset?.name ?? '全部条目' }}</span>
      </div>
    </div>

    <div class="lb-tabs">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        class="lb-tab"
        :class="{ active: activeTab === tab.id }"
        @click="activeTab = tab.id"
      >
        {{ tab.name }}
      </button>
    </div>

    <WorldInfoManager v-show="activeTab === 'world'" @change="refresh" />
    <PresetsManager v-show="activeTab === 'presets'" @change="refresh" />
    <SettingsPanel v-show="activeTab === 'settings'" :status="status" @change="refresh" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { api, type PluginStatus } from '../api'
import WorldInfoManager from '../components/WorldInfoManager.vue'
import PresetsManager from '../components/PresetsManager.vue'
import SettingsPanel from '../components/SettingsPanel.vue'

const activeTab = ref('world')
const status = ref<PluginStatus | null>(null)

const tabs = [
  { id: 'world', name: '世界书' },
  { id: 'presets', name: '预设管理' },
  { id: 'settings', name: '运行设置' },
]

const statusText = computed(() => {
  if (!status.value) return '状态检测中'
  if (!status.value.pluginEnabled) return '插件已禁用'
  if (!status.value.chatlunaReady) return 'ChatLuna 未就绪'
  return '注入链路正常'
})

const statusTagClass = computed(() => {
  if (!status.value?.pluginEnabled || !status.value?.chatlunaReady) return 'lb-tag-error'
  return 'lb-tag-success'
})

const refresh = async () => {
  try {
    status.value = await api.getStatus()
  } catch (error) {
    console.error('读取插件状态失败:', error)
  }
}

let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  refresh()
  // 运行时生效情况（对话次数、注入次数）定时刷新，方便边聊天边观察
  timer = setInterval(refresh, 5000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>
