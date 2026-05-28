# Odyssey Health Manager - System Architecture

```mermaid
graph TD

    %% External Users and Systems
    User[User<br/>Web Browser]
    AdminUser[Admin User<br/>Web Browser]
    ExtServer1[Odyssey Health Server 1<br/>External System]
    ExtServer2[Odyssey Health Server 2<br/>External System]
    ExtServerN[Odyssey Health Server N<br/>External System]

    %% Docker Network
    subgraph DockerNetwork["Docker Network (odyssey-health-manager-network)"]

        %% Frontend Container
        subgraph FrontendContainer["Frontend Container<br/>Port 6500"]
            Frontend[User Interface<br/>- Astro/React]
        end

        %% Backend Container
        subgraph BackendContainer["Backend Container<br/>Port 6501"]
            Backend[API Endpoints<br/>- Node.js/Express<br/>- JWT Authentication<br/>- API Endpoints<br/>- Business Logic]

            subgraph BackendServices["Backend Services"]
                AuthService[Auth Service<br/>- User Management<br/>- JWT Tokens<br/>- Role-based Access]
                MissionService[Mission Service<br/>- Mission CRUD<br/>- Configuration<br/>- Activation]
                AdminService[Admin Service<br/>- User Management<br/>- Server Management<br/>- System Config]
            end
        end

        %% Redis Container
        subgraph RedisContainer["Redis Container<br/>Port 6379 (Int) / 6502 (Ext)"]
            Redis[Redis Database<br/>- User Data<br/>- Session Storage<br/>- Mission Config<br/>- Health Data Cache]
        end

        %% Shared Schemas
        subgraph SharedSchemas["Shared Schemas"]
            Schemas[Zod Schemas<br/>- Type Definitions<br/>- Validation<br/>- API Contracts]
        end
    end

    %% External Network
    Internet[Internet/Network]

    %% User Connections
    User -.->|HTTPS/HTTP<br/>Port 6500| Internet
    AdminUser -.->|HTTPS/HTTP<br/>Port 6500| Internet
    Internet -.-> Frontend

    %% External Server Connections
    ExtServer1 -.->|HTTP/HTTPS API<br/>Health Data| Internet
    ExtServer2 -.->|HTTP/HTTPS API<br/>Health Data| Internet
    ExtServerN -.->|HTTP/HTTPS API<br/>Health Data| Internet

    %% Internal Container Communications
    Frontend -->|HTTP API Calls<br/>JWT Bearer Token<br/>Port 6501| Backend
    Frontend -.->|WebSocket<br/>Real-time Data<br/>JWT Auth| Backend

    Backend -->|Redis Protocol<br/>Port 6379| Redis

    Backend -.->|HTTP/HTTPS<br/>Health Data Fetch<br/>JWT Auth| ExtServer1
    Backend -.->|HTTP/HTTPS<br/>Health Data Fetch<br/>JWT Auth| ExtServer2
    Backend -.->|HTTP/HTTPS<br/>Health Data Fetch<br/>JWT Auth| ExtServerN

    %% Internal Service Dependencies
    Backend --> AuthService
    Backend --> MissionService
    Backend --> AdminService

    AuthService --> Redis
    MissionService --> Redis
    AdminService --> Redis

    %% Schema Dependencies
    Frontend -.->|Import Types| Schemas
    Backend -.->|Import Types| Schemas


    %% Add spacing configuration
    %%{init: {"flowchart": {"nodeSpacing": 0, "rankSpacing": 100}}}%%

    %% Beautiful, Accessible Color Styling
    classDef userClass fill:#E3F2FD,stroke:#1976D2,stroke-width:2px,color:#0D47A1
    classDef externalClass fill:#FFF3E0,stroke:#F57C00,stroke-width:2px,color:#E65100
    classDef networkClass fill:#FAFAFA,stroke:#616161,stroke-width:2px,color:#212121
    classDef containerClass fill:#E8F5E8,stroke:#388E3C,stroke-width:2px,color:#1B5E20
    classDef frontendClass fill:#E0F2F1,stroke:#00796B,stroke-width:2px,color:#004D40
    classDef backendClass fill:#EDE7F6,stroke:#5E35B1,stroke-width:2px,color:#311B92
    classDef serviceClass fill:#F3E5F5,stroke:#7B1FA2,stroke-width:2px,color:#4A148C
    classDef storageClass fill:#FFEBEE,stroke:#D32F2F,stroke-width:2px,color:#B71C1C
    classDef schemaClass fill:#E0F7FA,stroke:#0097A7,stroke-width:2px,color:#006064

    %% Apply Colors to Components
    class User,AdminUser userClass
    class ExtServer1,ExtServer2,ExtServerN externalClass
    class Internet networkClass
    class DockerNetwork,FrontendContainer,BackendContainer,RedisContainer containerClass
    class Frontend frontendClass
    class Backend,BackendServices backendClass
    class AuthService,MissionService,AdminService serviceClass
    class Redis storageClass
    class SharedSchemas,Schemas schemaClass

```

**Last Updated**: November 7, 2025  
**Version**: 0.1.0

## System Overview

The Odyssey Health Manager is a web-based monitoring dashboard designed to aggregate and visualize health check data from multiple distributed Odyssey Health Server instances. The system provides a centralized interface for monitoring system health, configuring missions, and managing health checks across multiple servers. Built with a microservices architecture, the application runs in containerized environments with stateless JWT authentication and real-time WebSocket streaming capabilities.

## Key Components

### Core Services

- **Frontend Service**: Astro-based static site with React components providing responsive user interface
- **Backend API**: Node.js/Express server handling business logic, authentication, and server orchestration
- **Redis Database**: Multi-purpose data store for user sessions, mission configurations, and health data caching
- **Authentication Service**: JWT-based stateless authentication with role-based access control
- **Mission Service**: Mission lifecycle management (CRUD operations, activation, configuration)
- **Admin Service**: User management, server configuration, and system administration
- **Shared Schemas**: Zod-based type definitions and validation shared between frontend and backend

### External Integrations

- **Odyssey Health Servers**: External systems providing health check data via REST APIs
- **WebSocket Streaming**: Real-time sensor data streaming from Odyssey Health Servers
- **JWT Authentication**: Token-based authentication for secure API access to external servers

### Data Flow Architecture

1. **User Authentication**: Users log in via JWT authentication, receiving stateless bearer tokens
2. **Mission Configuration**: Users create and configure missions with server associations and health checks
3. **Mission Activation**: Active mission establishes connections to configured Odyssey Health Servers
4. **Health Data Retrieval**: Backend fetches health check data from multiple servers via authenticated API calls
5. **Data Aggregation**: Health check results aggregated and cached in Redis with mission scoping
6. **Real-time Streaming**: WebSocket connections provide live sensor data from Odyssey Health Servers
7. **UI Presentation**: Frontend displays aggregated data in hierarchical, collapsible tables

### Performance Characteristics

- **Response Time**: Fast UI rendering with cached health check data from Redis
- **Polling Strategy**: Configurable server status polling (default 5-second intervals for active missions)
- **Caching**: Mission-scoped health check caching for reduced API calls to external servers
- **Scalability**: Stateless JWT authentication enables horizontal scaling
- **Responsive Design**: Mobile-first design with optimized performance on all screen sizes

### Security Model

- **JWT Authentication**: Stateless bearer tokens with configurable expiration (default 24 hours)
- **Role-Based Access Control**: Three user groups (Admin, TrustedUser, ReadOnlyUser) with granular permissions
- **Password Security**: bcrypt hashing with configurable rounds for secure password storage
- **Protected Endpoints**: Middleware-based authorization on all non-public API endpoints
- **WebSocket Security**: JWT token authentication via query parameters for real-time connections
- **Network Isolation**: Services communicate within isolated Docker network
- **Admin Bootstrap**: Secure admin user creation via environment variables on first startup
- **Self-Protection**: Admins cannot delete their own accounts to prevent system lockout

### User Management

- **User Groups**:
  - **Admin**: Full system access, user management, server configuration, all operations
  - **TrustedUser**: Mission management, health check configuration, read/write operations
  - **ReadOnlyUser**: View-only access to missions and health checks
- **Admin Capabilities**: Create/delete users, assign user groups, reset passwords, manage servers
- **User Registration**: Optional name fields (first/last name) for enhanced privacy
- **User Display**: Intelligent fallback logic (full name → username) for user identification

### Mission System

- **Mission Concept**: Named sets of application settings and server configurations
- **Mission Isolation**: Each user manages their own missions (no direct sharing)
- **Mission Components**:
  - Server associations (URLs, ports, JWT authentication)
  - Health check configurations (types, scoring rules, criteria)
  - Dashboard layouts and preferences
- **Import/Export**: JSON-based mission configuration export/import for easy sharing
- **Active Mission**: Single active mission per user for real-time monitoring

### Health Check System

- **Health Check Types**: BOOL, PERCENT, SCORE
- **Scoring Methods**:
  - **RULE_BASED**: Sensor data evaluated against configured rules
  - **AS_REPORTED**: Health values used as reported by Odyssey Health Servers
- **Scoring Criteria**: Flexible rule engine supporting sensor ID, field ID, tag matching, and comparison operators
- **Health Check Groups**: Hierarchical organization of health checks for better management
- **Repository System**: Reusable health check templates across missions

## Architecture Benefits

- **Multi-Server Aggregation**: Centralized monitoring of distributed Odyssey Health Server instances
- **Mission-Based Isolation**: Clear separation of configurations for different operational contexts
- **Stateless Authentication**: JWT tokens enable horizontal scaling without session synchronization
- **Real-Time Monitoring**: WebSocket streaming provides live sensor data updates
- **Role-Based Security**: Granular access control with three-tier permission system
- **Flexible Configuration**: User-defined health checks with rule-based scoring
- **Responsive Design**: Mobile-first approach ensures usability across all devices
- **Docker Deployment**: Containerized architecture for consistent deployment and scaling
- **Modular Architecture**: Clear separation of concerns with domain-driven design
- **Shared Type System**: Zod schemas ensure type safety across frontend and backend
