import { publicOptions } from '../public/options'
import { createLearningWorkspace, learningWorkspacePlugin } from '../lib/workspace'

const workspace = createLearningWorkspace(publicOptions)
export const publicTestPlugin = learningWorkspacePlugin(workspace)
export const useLearningProgress = () => workspace.progress
