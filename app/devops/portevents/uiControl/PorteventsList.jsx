'use client';
import { PorteventsSchema } from '../PorteventsSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import PorteventsActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function PorteventsList() {
//   return <SmartGrid moduleActions={PorteventsActions} schema={PorteventsSchema} title="Portevents" />;
// }PaidInvoicesSchema.label
export default function PorteventsList({
  fixedQuery = {},
  dataOut = {},
  title = PorteventsSchema.label,
  description = `${PorteventsSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = PorteventsActions,
  schema = PorteventsSchema,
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