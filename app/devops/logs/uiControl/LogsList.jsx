'use client';
import { LogsSchema } from '../LogsSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import LogsActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function LogsList() {
//   return <SmartGrid moduleActions={LogsActions} schema={LogsSchema} title="Logs" />;
// }PaidInvoicesSchema.label
export default function LogsList({
  fixedQuery = {},
  dataOut = {},
  title = LogsSchema.label,
  description = `${LogsSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = LogsActions,
  schema = LogsSchema,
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