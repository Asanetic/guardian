'use client';
import { SwitchactionsSchema } from '../SwitchactionsSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import SwitchactionsActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function SwitchactionsList() {
//   return <SmartGrid moduleActions={SwitchactionsActions} schema={SwitchactionsSchema} title="Switchactions" />;
// }PaidInvoicesSchema.label
export default function SwitchactionsList({
  fixedQuery = {},
  dataOut = {},
  title = SwitchactionsSchema.label,
  description = `${SwitchactionsSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = SwitchactionsActions,
  schema = SwitchactionsSchema,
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