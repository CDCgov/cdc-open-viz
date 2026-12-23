import MultiConfigTabs from './MultiConfigTabs'
import MultiTabs from './MultiTabs'

const Tabs: React.FC<{ isEditor: boolean; tabListId: string }> = ({ isEditor = false, tabListId }) => {
  return isEditor ? <MultiConfigTabs tabListId={tabListId} /> : <MultiTabs tabListId={tabListId} />
}

export default Tabs
