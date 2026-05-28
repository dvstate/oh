# Project Brief

## Overview

This project is a web-based application titled "Odyssey Health Monitor" which will be an internal tool for monitoring system health and prognostic indicators. The application will run from within a docker container, configured with environment variables, and will pull in health information in JSON format from one or many Odyssey Health Server instances via their web-based APIs. The application will then aggregate all data from all servers, organize, and present the data to the user. The data should be presented in a tabular fashion, but with the ability to display a hierachy of sub system information nested to any level.

## Core Requirements

- The site will provide visitors with the ability to view all aggregated health data in a tabular fashion.
- The component that renders the health data should support nesting of health data for sub-systems to any level.
- The component that renders the health data should allow the display of sub-system health to be toggleable by the user, which will collapse or expand the data as desired.
- The site will utilize responsive design principles so that all content looks great and is fully functional on all screen sizes.
- The site will provide a consistent header with a drop-down menu at the top of every page.
- The site header will display a round green/yellow/green status indicator light which will indicate the self-status of the health monitoring system itself.
- The site will provide a consistent footer at the bottom of every page.

## User Interface Requirements

### Missions

All settings and preferences are stored under the context of a Mission.

Mission could be "Local Development", "Sim Testing", "On-Water Demo", etc. The idea is a named set of application settings.

Missions are stored under user accounts. User accounts cannot share missions directly? Each user must configure their own mission, but settings can be imported/exported easily.

### Navigation Bar Requirements

- The top of every page on the site should present the same navigation bar.
- The user should be able to easily toggle between dark mode and light mode. The toggle should be a single push button on the nav bar.
- There should be two different React component implementations of the site's navigation bar: one for larger screens and one for smaller screens and mobile devices.
- Each of the two navigation bar menus should be easily configurable using two different configuration files, located in the config directory, which should be typescript files that define the menu options using JSON syntax. Each menu option in the config should have fields for it's display type (text, button, or horizontal line separator), icon name, label, description, and url that it links to.

#### Navigation Bar Requirements for Larger Screens

- The version of the navigation bar for larger screens should consist of the site's icon/logo on the very left, followed with a single row of drop-down menus, with each top-level menu consisting of an icon with a label to its right. When the user clicks on one of the top-level menu items, an attractive drop-down menu appears with sub-menu options.
- The contents of the navigation bar's drop-down menus should be rendered according to the configuration file previously discussed.
- The sub-menus should each have an icon on the left with a larger label on the right. An optional short description can be displayed beneath each sub-menu item.

#### Navigation Bar Requirements for Smaller Screens and Mobile Devices

- On smaller screens and mobile devices, the site should display the mobile version of the navigation bar, which will display the hamburger icon on the top right.
- When the user clicks the hamburger icon, a menu will appear on the right half of the screen which will display a vertical column of menu options.
- The contents of the navigation bar's menus should be rendered according to the configuration file previously discussed.

### Live Monitoring of Sensor Data

- By opening a websocket connection with an Odyssey Server instance, allow the user to view live incoming sensor data in a table, sorted by sensor then by field.

### Dashboards

- Dashboards shall show all health checks as configured by user.
- Each health check shall have an age indicator that updates at least 1Hz to reflect how old the data is.
- The UI shall inform the user of how much bandwidth is being used to stream health information to it and others.
  - Maybe have a separate page for monitoring bandwidth totals?

### Tools

- Needs a way to view version information of all components for troubleshooting issues.
