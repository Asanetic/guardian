'use client';
import { DbtablestatsSchema } from '../DbtablestatsSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import DbtablestatsActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function DbtablestatsList() {
//   return <SmartGrid moduleActions={DbtablestatsActions} schema={DbtablestatsSchema} title="Dbtablestats" />;
// }PaidInvoicesSchema.label
export default function DbtablestatsList({
  fixedQuery = {},
  dataOut = {},
  title = DbtablestatsSchema.label,
  description = `${DbtablestatsSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = DbtablestatsActions,
  schema = DbtablestatsSchema,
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