# Technical Context

## Technology Stack

- **Frontend**: Astro v5+ with React components written in Typescript
- **Styling**: Tailwind CSS
- **Forms**: React Hook Form with Zod validation
- **Icons**: React-Icons package
- **State Management**: Nanostores should be used for sharing state between React components.
- **Authentication**: JWT (JSON Web Token) based authentication system
- **Persistent Storage**: For persistently storing user-defined settings, the local filesystem should be used, and data will be in JSON format.
- **Infrastructure**: Application will run inside a Docker container.

## Development Environment

- **IDE/Editor**:
  - VSCode with the following extensions:
    - Prettier
    - ESLint
    - MDX
    - Mermaid
    - DevContainers
    - Container Tools
    - Astro
    - Cline
    - TailwindCSS (bradlc.vscode-tailwindcss)
- **DevContainer**:
  - The project should define a DevContainer using image: mcr.microsoft.com/devcontainers/typescript-node:22-bookworm. The DevContainer should install the following packages along with all of their dependencies:
    - curl
    - gnupg
    - git
    - docker-ce-cli
    - docker-compose-plugin
  - The DevContainer should specify zsh as the default shell.
  - The DevContainer should use the following command to create a git alias: git config --global alias.lg "log --color --graph --pretty=format:'%Cred%h%Creset -%C(yellow)%d%Creset %s %Cgreen(%cr) %C(bold blue)<%an>%Creset' --abbrev-commit"
- **Environment Variables**:
- **Testing**: Vitest for all unit and integration tests.
- **Source Control**: Source control should be managed by git.

## Architecture

- **Frontend-Backend Separation**: Static Astro site which will dynamically pull in health data from remote APIs.
- **Authentication Architecture**: JWT-based stateless authentication with Bearer token API access

## Dependencies

- **Frontend Dependencies**:
  - @astrojs/react, @astrojs/tailwind
  - react, react-dom, @types/react
  - react-hook-form, @hookform/resolvers, zod

## Critical Development Constraints

- **State Management in React**: Due to limitation with Astro, the useContext feature of React should NOT be used in ANY circumstance! This is critical because useContext cannot be relied upon in Astro. Any React components that require state values to be shared externally with other components should use Nanostores.
- **Using React Components in Astro Files**: When a React component needs to used in an Astro file, the component's tag should include 'client:only="react"' instead of 'client:load'. Otherwise, the component does not get hydrated properly on the client side. Therefore, NEVER EVER use 'client:load' inside the tag of a React component!
- **Configuration**: Configuration values are stored in config/index.ts. Other than the single protected and safeguarded usage at the top of this file, do NOT use process.env or import.meta or ANY reference to environment variables anywhere else in the file! Some client side code, such as for authentication, references this file, and these references introduce potential problems.

## React Constraints

- Do not EVER create a React component which conditionally returns PRIOR to calling useEffect, if used in the component!

## Technical Constraints

- **Performance**: Site must load quickly on mobile devices with poor connectivity
- **Browser Compatibility**: Support modern browsers (Chrome, Firefox, Safari, Edge)
- **Mobile First**: Responsive design prioritizing mobile experience

## Development Workflow

- **Version Control**: Git with feature branch workflow
- **CI/CD**: GitHub Actions for automated testing and deployment
- **Testing Strategy**: Playwright for E2E testing
- **Code Quality**: ESLint + Prettier for code formatting, TypeScript for type safety

## Development Stages

The stage of the project deployment should be dictated by value of NODE_ENV environment variable.
All stage values are described below:

- **development**: Configured for the local development server with live code updates.
- **testing**: Configured for testing with playwright.
- **staging**: Configured to deploy to production resources, but isolated data for preview and testing prior to production release.
- **production**: Configured for production use.

## Design Decisions

### Authentication System

The application uses JWT (JSON Web Token) based authentication for secure, stateless user access control:

- **JWT Token Authentication**: Stateless token-based authentication using industry-standard JWT
- **User Account Management**: Registration, login, and user information endpoints
- **Password Security**: bcrypt hashing with configurable rounds
- **API Protection**: All endpoints except `/` and `/health` require JWT authentication
- **WebSocket Authentication**: Real-time connections authenticated via JWT token query parameter
- **Performance Optimized**: No server-side session storage - tokens are self-contained

### OdysseyHealthClient

This application is a frontend which pulls health data from one or many Odyssey Health Server instances. Each Odyssey Health Server exposes a web-based API with endpoints for publishing data, accessing data, and other related tasks.

This application implements a OdysseyHealthClient client class written in TypeScript that contains all logic responsible for interacting with Odyssey Health Server instances.

#### Construction

The OdysseyHealthClient is configured upon construction with:

- URL and port number for an Odyssey Server instance
- AuthService instance for JWT authentication

#### JWT Authentication Integration

All OdysseyHealthClient methods now require JWT authentication:

- `getHealthChecks()` - Fetches health checks with JWT authentication
- `assignHealthCheck()` - Assigns health checks with JWT authentication
- `removeHealthCheck()` - Removes health checks with JWT authentication
- `updateHealthCheck()` - Updates health checks with JWT authentication
- `testConnection()` - Uses public `/health` endpoint (no authentication required)

#### Getting Current Health Check Data

The OdysseyHealthClient has a method for fetching the latest health check data, with the name of "getHealthChecks".

This method makes an authenticated HTTP GET request to the /health-checks endpoint at the server URL and port configured upon construction.

If the server is reachable and the JWT token is valid, it will return an array of health check data formatted like the following example:

```
[
  {
    "HealthCheckId": "docker_status_server",
    "HealthCheckType": "HealthCheckType.BOOL",
    "HealthStatus": [
      "No status received in past 30 seconds!"
    ],
    "HealthValue": false,
    "PrettyDesc": "Odyssey Server Container is Running",
    "PrettyName": "Odyssey Server",
    "ScoredAt": "2025-08-17T20:07:54.620923"
  },
  {
    "HealthCheckId": "docker_status_influx",
    "HealthCheckType": "HealthCheckType.PERCENT",
    "HealthStatus": [
      "No status received in past 30 seconds!"
    ],
    "HealthValue": 100,
    "PrettyDesc": "Odyssey InfluxDB Container is Running",
    "PrettyName": "InfluxDB",
    "ScoredAt": "2025-08-17T20:07:54.623297"
  }
```

### Settings

This application must have a Settings page which allows the user to manage different settings. Preferably, the settings page will have a sidebar on the left which functions as a menu for the different groups of settings.

When the user clicks a setting group, the right side of the page will display related settings for that particular group. The user will have the option of saving or canceling the changes.

### Settings: Odyssey Health Servers

One setting option on the sidebar of the Settings page should be for configuring Odyssey Health Server information.

The user should be presented with a list of curently configured servers, which consists of a URL/IP and a port number. The user should be able to view the current list, and easily remove servers from the list, edit servers on the list, and add new servers to the list.

The currently configured list of servers should be persisted to the "config/settings/servers.json" file in JSON syntax.

### Settings: Health Checks

A setting group should exist for "Health Checks".

This section will allow the user to define sets of individual health checks to be performed on a remote Odyssey Health Server.

The HealthCheck type should have the following schema:

- id: A required unique string of alphanumeric or underscore characters.
- type: A required enum value which can be one of [ "BOOL", "PERCENT", "SCORE" ]
- prettyName: A required pretty formatted name for presentation on user interface.
- prettyDesc: A required pretty formatted description of the health check for presentation.
- defaultValue: The required default value to be assigned to the health check.
- scoringMethod: A required enum value which be one of [ "RULE_BASED", "AS_REPORTED" ]
- scoringCriteria: An optional array, that is required if scoringMethod is "RULE_BASED", of 1 or more JSON objects of ScoringCriteria type.

The ScoringCriteria type should have the following schema:

- sensorId: A required sensor id value to match in an InfluxDB database.
- fieldId: A required field id value to match in an InfluxDB database.
- tagValues: An optional set of key-value pairs of tags to also match in the InfluxDB database.
- rule: A required enum value equal to one of: [ "EqualTo", "LessThan", "GreaterThan", "AgeOlderThan" ]
- criteria: A required string or numeric value to be used along with the rule.
- healthValue: A required boolean or numeric value to be assigned as the health check's value.

The "Health Checks" settings group should provide the user with a list of already defined health checks, sorted by id, with options to edit each health check, delete each health check, and add new health checks to the list.

### Settings: Dashboards

TBD

### Settings: Import / Export

Since the application settings are stored in the browser's localStorage, if the user switches to another computer or browser, they will have to reconfigure all of their user settings. To simplify the process of a user moving all of their settings to another computer or browser, there should be a way for the user to Export all of their settings, in JSON format, to a single file, and also a way to import all settings from such a file.

Therefore, there should be a Settings group for "Import / Export".

When the "Import / Export" group is elected, the content area shall display a large text area containing all current settings in a single JSON structure. It shall have a Copy button that allows the user to copy the currently displayed settings to the clipboard. There shall be a Download button to allow the user to download the contents as a file. And there shall be an Import button to allow the user to upload a new JSON-based settings file.

### Settings: About

When the user selects the "About" settings group, it should display a list of information about the web application.

Some of the information should be dynamically presented from sources that get created when the application is built via "npm run build" or even better if it could work with "npm run dev" as well, or at least warn the user that the app is running in dev mode and all information isn't available.

The information that needs to be dynamically presented include:

- Application Version: A version number string pulled from most recent git tag on main branch.
- Git Commit: The hash of the git commit from which the sources were built.
- Environment: The current NODE_ENV environment the server is running.
- Build Date: The date the code was built.

## Patterns and Conventions

- **Coding Standards**: TypeScript strict mode, functional components with hooks
- **Design Patterns**: Component composition, custom hooks for shared logic
- **Naming Conventions**: PascalCase for components, camelCase for functions/variables
- **Authentication Patterns**: JWT tokens stored in localStorage, Bearer token authentication for API calls
- **Project Structure**:

The project's directory structure should be as follows:

```
/
├── src/
│   ├── components/       # React components
│   │   ├── auth/         # Authentication components
│   │   ├── tools/        # Tools components (sensor monitoring, etc.)
│   │   └── servers/      # Server management components
│   ├── config/           # Configuration values that change frequently due to stages, etc.
│   │   └── config.ts     # App configuration exports (region, stage, etc.)
│   ├── layouts/          # Astro layouts
│   ├── lib/              # Utilities and configurations
│   │   ├── auth-service.ts        # JWT authentication service
│   │   ├── odyssey-health-client.ts # API client with JWT auth
│   │   └── schemas.ts    # Zod schema definitions
│   ├── pages/            # Astro pages
│   ├── stores/           # State management
│   │   └── auth.ts       # Authentication state management
│   ├── styles/           # Global styles
│   ├── util/             # Utility functions
│   └── types/            # TypeScript type definitions (in index.ts)
│       └── auth.ts       # Authentication type definitions
├── tests/                # Playwright tests
├── public/               # Static assets
├── doc/                  # Documentation
│   ├── JWT_AUTH.md       # JWT authentication system documentation
│   └── AUTH_IMPLEMENTATION_GUIDE.md # Legacy auth guide (deprecated)
└── config files          # Configuration files
```

## Known Technical Debt

- **Legacy Documentation**: `doc/AUTH_IMPLEMENTATION_GUIDE.md` contains deprecated session-based authentication information and should be updated or removed
- **Migration Testing**: JWT authentication migration needs comprehensive testing with backend server
