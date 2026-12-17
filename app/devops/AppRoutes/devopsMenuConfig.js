// devopsMenuConfig.js
//
// Sidebar menu for the "devops" app. Extended by clone-module.js: modules you
// confirm are added below, grouped by the first word of their table name
// (fuel_stations, fuel_pumps -> "Fuel"). Modules already here are never duplicated,
// and the file is copied to _recycled/ before any change - so reorder, rename,
// regroup, add dashboards or quick actions and set `roles` freely.
// Your own grouping: app/<app>/AppRoutes/menuGroups.txt  ("Sales = fuel_sales, sales_orders").


export const devopsSidebarConfig = [

  // ============================================================
  // HOME  (added by clone-module.js)
  // ============================================================

  {
    type: "link",
    label: "Dashboard",
    icon: "fa fa-dashboard",
    href: (routes) => `${routes.devops}/dashboard/main`,
    roles: []
  },


  // ============================================================
  // ALERTS  (added by clone-module.js)
  // ============================================================

  {
    type: "submenu",
    label: "Alerts",
    icon: "fa fa-folder-o",
    roles: [],
    items: [

      {
        label: "Add New Alert",
        href: (routes) => `${routes.devops}/alerts/profile`,
        roles: []
      },
      {
        label: "Manage Alerts",
        href: (routes) => `${routes.devops}/alerts/list?setgv=sheet`,
        roles: []
      },
      {
        label: "View Alerts",
        href: (routes) => `${routes.devops}/alerts/list?setgv=table`,
        roles: []
      },
      {
        label: "Import Alerts",
        href: (routes) => `${routes.devops}/alerts/import`,
        roles: []
      }

    ]
  },

  // ============================================================
  // APP SNAPSHOTS  (added by clone-module.js)
  // ============================================================

  {
    type: "submenu",
    label: "App snapshots",
    icon: "fa fa-folder-o",
    roles: [],
    items: [

      {
        label: "Add New App snapshot",
        href: (routes) => `${routes.devops}/appsnapshots/profile`,
        roles: []
      },
      {
        label: "Manage App snapshots",
        href: (routes) => `${routes.devops}/appsnapshots/list?setgv=sheet`,
        roles: []
      },
      {
        label: "View App snapshots",
        href: (routes) => `${routes.devops}/appsnapshots/list?setgv=table`,
        roles: []
      },
      {
        label: "Import App snapshots",
        href: (routes) => `${routes.devops}/appsnapshots/import`,
        roles: []
      }

    ]
  },

  // ============================================================
  // DB  (menu group - added by clone-module.js)
  // ============================================================

  {
    type: "submenu",
    label: "Db",
    icon: "fa fa-folder-o",
    roles: [],
    items: [
      // <menu-group:db>
      {
        type: "submenu",
        label: "Instances",
        icon: "fa fa-circle-o",
        roles: [],
        items: [
          {
            label: "Add New Instance",
            href: (routes) => `${routes.devops}/dbinstances/profile`,
            roles: []
          },
          {
            label: "Manage Instances",
            href: (routes) => `${routes.devops}/dbinstances/list?setgv=sheet`,
            roles: []
          },
          {
            label: "View Instances",
            href: (routes) => `${routes.devops}/dbinstances/list?setgv=table`,
            roles: []
          },
          {
            label: "Import Instances",
            href: (routes) => `${routes.devops}/dbinstances/import`,
            roles: []
          }
        ]
      },
      {
        type: "submenu",
        label: "Table stats",
        icon: "fa fa-circle-o",
        roles: [],
        items: [
          {
            label: "Add New Table stat",
            href: (routes) => `${routes.devops}/dbtablestats/profile`,
            roles: []
          },
          {
            label: "Manage Table stats",
            href: (routes) => `${routes.devops}/dbtablestats/list?setgv=sheet`,
            roles: []
          },
          {
            label: "View Table stats",
            href: (routes) => `${routes.devops}/dbtablestats/list?setgv=table`,
            roles: []
          },
          {
            label: "Import Table stats",
            href: (routes) => `${routes.devops}/dbtablestats/import`,
            roles: []
          }
        ]
      },
      {
        type: "submenu",
        label: "Watch tables",
        icon: "fa fa-circle-o",
        roles: [],
        items: [
          {
            label: "Add New Watch table",
            href: (routes) => `${routes.devops}/dbwatchtables/profile`,
            roles: []
          },
          {
            label: "Manage Watch tables",
            href: (routes) => `${routes.devops}/dbwatchtables/list?setgv=sheet`,
            roles: []
          },
          {
            label: "View Watch tables",
            href: (routes) => `${routes.devops}/dbwatchtables/list?setgv=table`,
            roles: []
          },
          {
            label: "Import Watch tables",
            href: (routes) => `${routes.devops}/dbwatchtables/import`,
            roles: []
          }
        ]
      },
      // </menu-group:db>
    ]
  },

  // ============================================================
  // DEPLOYMENTS  (added by clone-module.js)
  // ============================================================

  {
    type: "submenu",
    label: "Deployments",
    icon: "fa fa-folder-o",
    roles: [],
    items: [

      {
        label: "Add New Deployment",
        href: (routes) => `${routes.devops}/deployments/profile`,
        roles: []
      },
      {
        label: "Manage Deployments",
        href: (routes) => `${routes.devops}/deployments/list?setgv=sheet`,
        roles: []
      },
      {
        label: "View Deployments",
        href: (routes) => `${routes.devops}/deployments/list?setgv=table`,
        roles: []
      },
      {
        label: "Import Deployments",
        href: (routes) => `${routes.devops}/deployments/import`,
        roles: []
      }

    ]
  },

  // ============================================================
  // FILE CHANGES  (added by clone-module.js)
  // ============================================================

  {
    type: "submenu",
    label: "File changes",
    icon: "fa fa-file-o",
    roles: [],
    items: [

      {
        label: "Add New File change",
        href: (routes) => `${routes.devops}/filechanges/profile`,
        roles: []
      },
      {
        label: "Manage File changes",
        href: (routes) => `${routes.devops}/filechanges/list?setgv=sheet`,
        roles: []
      },
      {
        label: "View File changes",
        href: (routes) => `${routes.devops}/filechanges/list?setgv=table`,
        roles: []
      },
      {
        label: "Import File changes",
        href: (routes) => `${routes.devops}/filechanges/import`,
        roles: []
      }

    ]
  },

  // ============================================================
  // IP WHITELIST  (added by clone-module.js)
  // ============================================================

  {
    type: "submenu",
    label: "IP whitelist",
    icon: "fa fa-folder-o",
    roles: [],
    items: [

      {
        label: "Add New IP whitelist",
        href: (routes) => `${routes.devops}/ipwhitelist/profile`,
        roles: []
      },
      {
        label: "Manage IP whitelist",
        href: (routes) => `${routes.devops}/ipwhitelist/list?setgv=sheet`,
        roles: []
      },
      {
        label: "View IP whitelist",
        href: (routes) => `${routes.devops}/ipwhitelist/list?setgv=table`,
        roles: []
      },
      {
        label: "Import IP whitelist",
        href: (routes) => `${routes.devops}/ipwhitelist/import`,
        roles: []
      }

    ]
  },

  // ============================================================
  // LOGIN EVENTS  (added by clone-module.js)
  // ============================================================

  {
    type: "submenu",
    label: "Login events",
    icon: "fa fa-calendar",
    roles: [],
    items: [

      {
        label: "Add New Login event",
        href: (routes) => `${routes.devops}/loginevents/profile`,
        roles: []
      },
      {
        label: "Manage Login events",
        href: (routes) => `${routes.devops}/loginevents/list?setgv=sheet`,
        roles: []
      },
      {
        label: "View Login events",
        href: (routes) => `${routes.devops}/loginevents/list?setgv=table`,
        roles: []
      },
      {
        label: "Import Login events",
        href: (routes) => `${routes.devops}/loginevents/import`,
        roles: []
      }

    ]
  },

  // ============================================================
  // LOGS  (added by clone-module.js)
  // ============================================================

  {
    type: "submenu",
    label: "Logs",
    icon: "fa fa-history",
    roles: [],
    items: [

      {
        label: "Add New Log",
        href: (routes) => `${routes.devops}/logs/profile`,
        roles: []
      },
      {
        label: "Manage Logs",
        href: (routes) => `${routes.devops}/logs/list?setgv=sheet`,
        roles: []
      },
      {
        label: "View Logs",
        href: (routes) => `${routes.devops}/logs/list?setgv=table`,
        roles: []
      },
      {
        label: "Import Logs",
        href: (routes) => `${routes.devops}/logs/import`,
        roles: []
      }

    ]
  },

  // ============================================================
  // PORT EVENTS  (added by clone-module.js)
  // ============================================================

  {
    type: "submenu",
    label: "Port events",
    icon: "fa fa-calendar",
    roles: [],
    items: [

      {
        label: "Add New Port event",
        href: (routes) => `${routes.devops}/portevents/profile`,
        roles: []
      },
      {
        label: "Manage Port events",
        href: (routes) => `${routes.devops}/portevents/list?setgv=sheet`,
        roles: []
      },
      {
        label: "View Port events",
        href: (routes) => `${routes.devops}/portevents/list?setgv=table`,
        roles: []
      },
      {
        label: "Import Port events",
        href: (routes) => `${routes.devops}/portevents/import`,
        roles: []
      }

    ]
  },

  // ============================================================
  // SERVER  (menu group - added by clone-module.js)
  // ============================================================

  {
    type: "submenu",
    label: "Server",
    icon: "fa fa-folder-o",
    roles: [],
    items: [
      // <menu-group:server>
      {
        type: "submenu",
        label: "Checks",
        icon: "fa fa-circle-o",
        roles: [],
        items: [
          {
            label: "Add New Check",
            href: (routes) => `${routes.devops}/serverchecks/profile`,
            roles: []
          },
          {
            label: "Manage Checks",
            href: (routes) => `${routes.devops}/serverchecks/list?setgv=sheet`,
            roles: []
          },
          {
            label: "View Checks",
            href: (routes) => `${routes.devops}/serverchecks/list?setgv=table`,
            roles: []
          },
          {
            label: "Import Checks",
            href: (routes) => `${routes.devops}/serverchecks/import`,
            roles: []
          }
        ]
      },
      {
        type: "submenu",
        label: "Disks",
        icon: "fa fa-circle-o",
        roles: [],
        items: [
          {
            label: "Add New Disk",
            href: (routes) => `${routes.devops}/serverdisks/profile`,
            roles: []
          },
          {
            label: "Manage Disks",
            href: (routes) => `${routes.devops}/serverdisks/list?setgv=sheet`,
            roles: []
          },
          {
            label: "View Disks",
            href: (routes) => `${routes.devops}/serverdisks/list?setgv=table`,
            roles: []
          },
          {
            label: "Import Disks",
            href: (routes) => `${routes.devops}/serverdisks/import`,
            roles: []
          }
        ]
      },
      {
        type: "submenu",
        label: "Metrics",
        icon: "fa fa-circle-o",
        roles: [],
        items: [
          {
            label: "Add New Metric",
            href: (routes) => `${routes.devops}/servermetrics/profile`,
            roles: []
          },
          {
            label: "Manage Metrics",
            href: (routes) => `${routes.devops}/servermetrics/list?setgv=sheet`,
            roles: []
          },
          {
            label: "View Metrics",
            href: (routes) => `${routes.devops}/servermetrics/list?setgv=table`,
            roles: []
          },
          {
            label: "Import Metrics",
            href: (routes) => `${routes.devops}/servermetrics/import`,
            roles: []
          }
        ]
      },
      {
        type: "submenu",
        label: "Servers",
        icon: "fa fa-circle-o",
        roles: [],
        items: [
          {
            label: "Add New Server",
            href: (routes) => `${routes.devops}/servers/profile`,
            roles: []
          },
          {
            label: "Manage Servers",
            href: (routes) => `${routes.devops}/servers/list?setgv=sheet`,
            roles: []
          },
          {
            label: "View Servers",
            href: (routes) => `${routes.devops}/servers/list?setgv=table`,
            roles: []
          },
          {
            label: "Import Servers",
            href: (routes) => `${routes.devops}/servers/import`,
            roles: []
          }
        ]
      },
      // </menu-group:server>
    ]
  },

  // ============================================================
  // SWITCH ACTIONS  (added by clone-module.js)
  // ============================================================

  {
    type: "submenu",
    label: "Switch actions",
    icon: "fa fa-folder-o",
    roles: [],
    items: [

      {
        label: "Add New Switch action",
        href: (routes) => `${routes.devops}/switchactions/profile`,
        roles: []
      },
      {
        label: "Manage Switch actions",
        href: (routes) => `${routes.devops}/switchactions/list?setgv=sheet`,
        roles: []
      },
      {
        label: "View Switch actions",
        href: (routes) => `${routes.devops}/switchactions/list?setgv=table`,
        roles: []
      },
      {
        label: "Import Switch actions",
        href: (routes) => `${routes.devops}/switchactions/import`,
        roles: []
      }

    ]
  }
];
