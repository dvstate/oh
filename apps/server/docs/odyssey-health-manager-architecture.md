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

**Last Updated**: September 5, 2025  
**Version**: 0.0.1
