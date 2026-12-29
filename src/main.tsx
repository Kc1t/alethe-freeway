import type { PluginContext } from './alethe'
import { Panel } from './components/Panel'
import { reset, start } from './freeway'
import { bindHost } from './host'
import { en } from './messages/en'
import { ptBR } from './messages/pt-BR'
import { zhCN } from './messages/zh-CN'

const PLUGIN_ID = 'alethe.freeway'
const VIEW_ID = 'freeway'

function activate(context: PluginContext): void {
  bindHost(context)
  context.registerMessages('en', en)
  context.registerMessages('pt-BR', ptBR)
  context.registerMessages('zh-CN', zhCN)
  context.registerView(VIEW_ID, Panel)
  // `start` reports its own failures in the panel, so activation does not wait for the network.
  void start()
}

// OpenCode stays as the person left it: turning Freeway off is the switch in the panel.
function deactivate(): void {
  reset()
}

window.alethe?.registerPlugin(PLUGIN_ID, { activate, deactivate })
