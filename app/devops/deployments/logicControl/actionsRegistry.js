/**
 * Register real behavior here, once per action key. Both grid rowLinks
 * AND profile-level buttons (schema.profileActions) route through this
 * SAME registry — one place to add new behavior, works everywhere.
 *
 * Every registered function receives ONE ctx object instead of a fixed
 * list of positional args — see actionRegistryDocs.md (same folder) for
 * the full ctx field list and worked examples for every action shape
 * used elsewhere in this app (cross-module popups, preset create forms,
 * quick-edit modals, grid-toolbar smart filters, sending messages, etc).
 * Copy the block that matches what you're building from there.
 *
 * NOTE: "delete" and "clone" are intercepted directly by
 * useEntityFormController before they ever reach this registry — don't
 * register functions under those two keys, they will never fire.
 */

// <auto-relations:imports>
import React from 'react';
import { MosyCard } from "../../../components/MosyCard";
import ViewAllLink from "../../../components/ViewAllLink";
import { openEntityCreateModal, buildPresetFromRow } from "../../moduleControl/UiControl/EntityCreateModal";
import FilechangesProfile from "../../filechanges/uiControl/FilechangesProfile";
import { openSmartDateFilter } from "../../moduleControl/UiControl/smartFilterActions";
import { openSmartMapFilter } from "../../moduleControl/UiControl/smartFilterActions";
import { ServersSchema } from "../../servers/ServersSchema";
import { FilechangesSchema } from "../../filechanges/FilechangesSchema";
// </auto-relations:imports>


const DeploymentsActions = {
  // Bound by gridOptions.checkFunction in schema.js. Fires with every row
  // the user ticked in the grid's checkbox column. Swap the display-name
  // fallback chain for whatever field this module's rows actually have.
  gridCheckBoxAction: async ({ rows }) => {
    const displayName = (row) => row?.title || row?.name || row?.record_id || 'record';
    alert(`${rows.length} record(s) selected: ${rows.map(displayName).join(', ')}`);
  },

  // Add more as needed — see actionRegistryDocs.md for patterns to copy.
  // Every one of them gets whatever's on ctx: { rows, schema, router,
  // refresh, create, update, remove, filter, setFilterValue,
  // setAdvancedQuery, setDateRange, applyFilter, clearFilterValue }.

  // <auto-relations:actions>
  add_deployments_filechanges: ({ rows, refresh }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const fk = FilechangesSchema.fields?.find((f) => f.key === 'deployment_id');
    // other FKs this row shares with the form: carried over only when the row has a value, else left for the user to pick
    const carried = [
      { column: 'server_id', mirrors: [] },
    ].filter(({ column }) => row[column] !== undefined && row[column] !== null && row[column] !== '');
    const carriedPreset = {};
    const carriedLocked = [];
    carried.forEach(({ column, mirrors }) => {
      const labelKey = FilechangesSchema.fields?.find((f) => f.key === column)?.labelKey;
      const copies = [labelKey, ...mirrors].filter((k) => k && row[k] !== undefined);
      carriedPreset[column] = row[column];
      copies.forEach((k) => { carriedPreset[k] = row[k]; });
      carriedLocked.push(column, ...new Set([...(labelKey ? [labelKey] : []), ...copies]));
    });
    openEntityCreateModal({
      ProfileComponent: FilechangesProfile,
      schema: FilechangesSchema,
      title: `New File change — ${row.version || row.record_id}`,
      presetValues: {
        ...buildPresetFromRow(row, [
          { sourceKey: 'record_id', destKey: 'deployment_id', destSchema: FilechangesSchema, labelValue: row.version },
        ]),
        ...carriedPreset,
      },
      lockedFields: ['deployment_id', fk?.labelKey, ...carriedLocked].filter(Boolean), // mapped from the row: not shown, not editable, still saved
      onSaved: refresh,
    });
  },

  filter_deployments_finished_at: (ctx) => openSmartDateFilter(ctx, {
    title: 'Filter by finished at',
    columnKey: 'finished_at',
    inputType: 'datetime-local',
    combine: true,
  }),

  filter_deployments_servers: (ctx) => openSmartMapFilter(ctx, {
    title: 'Filter by server',
    searchSchema: ServersSchema,
    displayField: 'name',
    valueField: 'record_id',
    localColumnKey: 'server_id',
    combine: true,
  }),

  filter_deployments_started_at: (ctx) => openSmartDateFilter(ctx, {
    title: 'Filter by started at',
    columnKey: 'started_at',
    inputType: 'datetime-local',
    combine: true,
  }),

  view_deployments_filechanges: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const { default: FilechangesList } = await import('../../filechanges/uiControl/FilechangesList');
    const fixedQuery = { deploymentId: btoa(row.record_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/filechanges/list?${new URLSearchParams({ file_changes_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(FilechangesList, {
        customProfilePath: '../filechanges/profile',
        title: `File changes — ${row.version || row.record_id}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },

  view_deployments_servers_profile: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.server_id) return;
    const { default: ServersList } = await import('../../servers/uiControl/ServersList');
    const fixedQuery = { recordId: btoa(row.server_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/servers/list?${new URLSearchParams({ servers_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(ServersList, {
        customProfilePath: '../servers/profile',
        title: `Server — ${row.name || ''}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },
  // </auto-relations:actions>
};


export default DeploymentsActions
