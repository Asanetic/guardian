'use client';
import { ServersSchema } from '../ServersSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import ServersActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function ServersList() {
//   return <SmartGrid moduleActions={ServersActions} schema={ServersSchema} title="Servers" />;
// }PaidInvoicesSchema.label
export default function ServersList({
  fixedQuery = {},
  dataOut = {},
  title = ServersSchema.label,
  description = `${ServersSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = ServersActions,
  schema = ServersSchema,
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