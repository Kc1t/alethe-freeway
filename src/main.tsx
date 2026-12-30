import type { PluginContext } from './alethe'
import { Details } from './components/Details'
import { Outdated } from './components/Outdated'
import { Panel } from './components/Panel'
import { DETAILS_ID, editCombo, reset, start } from './freeway'
import { bindHost } from './host'
import { en } from './messages/en'
import { ptBR } from './messages/pt-BR'
import { zhCN } from './messages/zh-CN'

const PLUGIN_ID = 'alethe.freeway'
const VIEW_ID = 'freeway'
/** The chat of Alethe runs it with the id of the combo that a message went through. */
const EDIT_COMBO_ID = 'freeway.editCombo'

function activate(context: PluginContext): void {
  bindHost(context)
  context.registerMessages('en', en)
  context.registerMessages('pt-BR', ptBR)
  context.registerMessages('zh-CN', zhCN)
  if (!('Switch' in context.components)) {
    context.registerView(VIEW_ID, Outdated)
    return
  }
  context.registerView(VIEW_ID, Panel)
  context.contributes.modal({ id: DETAILS_ID, component: Details })
  context.registerCommand(EDIT_COMBO_ID, editCombo)
  // `start` reports its own failures in the panel, so activation does not wait for the network.
  void start()
}

// OpenCode stays as the person left it: turning Freeway off is the switch in the panel.
function deactivate(): void {
  reset()
}

window.alethe?.registerPlugin(PLUGIN_ID, { activate, deactivate })
