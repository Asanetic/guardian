'use client';
import { AlertsSchema } from '../AlertsSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import AlertsActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function AlertsList() {
//   return <SmartGrid moduleActions={AlertsActions} schema={AlertsSchema} title="Alerts" />;
// }PaidInvoicesSchema.label
export default function AlertsList({
  fixedQuery = {},
  dataOut = {},
  title = AlertsSchema.label,
  description = `${AlertsSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = AlertsActions,
  schema = AlertsSchema,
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