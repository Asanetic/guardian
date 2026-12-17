'use client';
import { LogineventsSchema } from '../LogineventsSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import LogineventsActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function LogineventsList() {
//   return <SmartGrid moduleActions={LogineventsActions} schema={LogineventsSchema} title="Loginevents" />;
// }PaidInvoicesSchema.label
export default function LogineventsList({
  fixedQuery = {},
  dataOut = {},
  title = LogineventsSchema.label,
  description = `${LogineventsSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = LogineventsActions,
  schema = LogineventsSchema,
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