import { Context } from '@koishijs/client'
import App from './pages/index.vue'
import './styles.css'

export default (ctx: Context) => {
  ctx.page({
    name: '世界书与预设',
    path: '/lorebook',
    component: App,
  })
}
