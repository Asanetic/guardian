'use client';
import { IpwhitelistSchema } from '../IpwhitelistSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import IpwhitelistActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function IpwhitelistList() {
//   return <SmartGrid moduleActions={IpwhitelistActions} schema={IpwhitelistSchema} title="Ipwhitelist" />;
// }PaidInvoicesSchema.label
export default function IpwhitelistList({
  fixedQuery = {},
  dataOut = {},
  title = IpwhitelistSchema.label,
  description = `${IpwhitelistSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = IpwhitelistActions,
  schema = IpwhitelistSchema,
  hiddenActions=[],

}) {
  return (
    <GridViewSwitcher
      table={SmartGridClean}
      sheet={ExcelSheetGrid}
      start="table"
      moduleActions={moduleActions}
      schema={schema}
      title={title}
      description={description}
      customProfilePath={customProfilePath}
      fixedQuery={fixedQuery}
      dataOut={dataOut}
      hiddenActions={hiddenActions}
    />
  );
}