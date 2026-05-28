# Odyssey Health Server - System Architecture

```mermaid
graph TD

    %% External Users and Systems
    DataPub1[Data Publisher 1<br/>External Sensor System]
    DataPub2[Data Publisher 2<br/>External Sensor System]
    DataPubN[Data Publisher N<br/>External Sensor System]
    AdminUser[Admin User<br/>Web Browser]
    UIClient[UI Client<br/>Dashboard/Monitor]

    %% Docker Network
    subgraph DockerNetwork["Docker Network (odyssey-health-network)"]

        %% Odyssey Server Container
        subgraph OdysseyContainer["Odyssey Server Container<br/>Port 8000"]
            OdysseyServer[Main API Server<br/>- FastAPI/Python<br/>- JWT Authentication<br/>- Sensor Data Ingestion<br/>- WebSocket Streaming<br/>- Health Check APIs]

            subgraph OdysseyServices["API Modules"]
                SensorAPI[Sensor API<br/>- Data Ingestion<br/>- Validation<br/>- Queue Publishing]
                AdminAPI[Admin API<br/>- Publisher Config<br/>- Manager Config<br/>- System Bootstrap]
                MissionAPI[Mission API<br/>- Mission CRUD<br/>- Health Check Config<br/>- Activation]
                HealthAPI[Health Check API<br/>- Results Retrieval<br/>- Status Monitoring]
                SystemAPI[System API<br/>- Health Endpoints<br/>- Metrics<br/>- Performance]
                WSManager[WebSocket Manager<br/>- Real-time Streaming<br/>- Connection Management]
            end
        end

        %% Redis Container
        subgraph RedisContainer["Redis Container<br/>Port 6379"]
            Redis[Redis Database<br/>- Message Queue<br/>- Health Check Cache<br/>- Session Storage<br/>- Mission Storage]
        end

        %% InfluxDB Container
        subgraph InfluxContainer["InfluxDB Container<br/>Port 8087"]
            InfluxDB[InfluxDB Database<br/>- Time-series Storage<br/>- Sensor Data Archive<br/>- Historical Analytics]
        end

        %% Health Check Worker Container
        subgraph WorkerContainer["Health Check Worker Container<br/>(2 Replicas)"]
            Worker[Health Check Worker<br/>- Mission Discovery<br/>- Rule Processing<br/>- Health Scoring<br/>- Result Caching]
        end

        %% Influx Publisher Container
        subgraph PublisherContainer["Influx Publisher Container"]
            Publisher[Influx Publisher<br/>- WebSocket Client<br/>- Data Transformation<br/>- Batch Processing]
        end

        %% System Health Monitor Container
        subgraph MonitorContainer["System Health Monitor Container"]
            Monitor[System Monitor<br/>- Component Health<br/>- Performance Metrics<br/>- Alerting]
        end

        %% Shared Libraries
        subgraph SharedLibs["Shared Libraries"]
            SharedModels[Shared Components<br/>- Pydantic Models<br/>- Authentication<br/>- Utilities<br/>- Services]
        end
    end

    %% External Network
    Internet[Internet/Network]

    %% External Connections
    DataPub1 -.->|HTTP POST<br/>Sensor Data<br/>JWT Auth| Internet
    DataPub2 -.->|HTTP POST<br/>Sensor Data<br/>JWT Auth| Internet
    DataPubN -.->|HTTP POST<br/>Sensor Data<br/>JWT Auth| Internet
    AdminUser -.->|HTTPS<br/>Admin Operations<br/>JWT Auth| Internet
    UIClient -.->|HTTP/WebSocket<br/>Data Streaming<br/>Health Checks| Internet
    Internet --> OdysseyServer

    %% Internal Container Communications
    OdysseyServer -->|Redis Protocol<br/>Queue Operations<br/>Port 6379| Redis
    OdysseyServer -.->|WebSocket<br/>Real-time Stream<br/>Sensor Data| Publisher

    Worker -->|Redis Protocol<br/>Queue Processing<br/>Cache Updates<br/>Port 6379| Redis

    Publisher -->|HTTP API<br/>Batch Writes<br/>Port 8087| InfluxDB

    Monitor -->|HTTP Health Checks<br/>Component Status| OdysseyServer
    Monitor -->|Redis Protocol<br/>Status Updates<br/>Port 6379| Redis
    Monitor -->|HTTP API<br/>Database Health<br/>Port 8087| InfluxDB

    %% Internal API Dependencies
    OdysseyServer --> SensorAPI
    OdysseyServer --> AdminAPI
    OdysseyServer --> MissionAPI
    OdysseyServer --> HealthAPI
    OdysseyServer --> SystemAPI
    OdysseyServer --> WSManager

    SensorAPI --> Redis
    AdminAPI --> Redis
    MissionAPI --> Redis
    HealthAPI --> Redis
    WSManager -.->|WebSocket Streams| Publisher

    %% Shared Library Dependencies
    OdysseyServer -.->|Import Components| SharedModels
    Worker -.->|Import Components| SharedModels
    Publisher -.->|Import Components| SharedModels
    Monitor -.->|Import Components| SharedModels

    %% Data Flow Annotations
    Redis -.->|Sensor Queue<br/>FIFO Processing| Worker
    Worker -.->|Health Results<br/>Cached Results| Redis

    %% Add spacing configuration
    %%{init: {"flowchart": {"nodeSpacing": 0, "rankSpacing": 100}}}%%

    %% Beautiful, Accessible Color Styling
    classDef userClass fill:#E3F2FD,stroke:#1976D2,stroke-width:2px,color:#0D47A1
    classDef externalClass fill:#FFF3E0,stroke:#F57C00,stroke-width:2px,color:#E65100
    classDef networkClass fill:#FAFAFA,stroke:#616161,stroke-width:2px,color:#212121
    classDef containerClass fill:#E8F5E8,stroke:#388E3C,stroke-width:2px,color:#1B5E20
    classDef serverClass fill:#EDE7F6,stroke:#5E35B1,stroke-width:2px,color:#311B92
    classDef apiClass fill:#F3E5F5,stroke:#7B1FA2,stroke-width:2px,color:#4A148C
    classDef storageClass fill:#FFEBEE,stroke:#D32F2F,stroke-width:2px,color:#B71C1C
    classDef processingClass fill:#E0F2F1,stroke:#00796B,stroke-width:2px,color:#004D40
    classDef sharedClass fill:#E0F7FA,stroke:#0097A7,stroke-width:2px,color:#006064

    %% Apply Colors to Components
    class DataPub1,DataPub2,DataPubN,AdminUser,UIClient userClass
    class Internet networkClass
    class DockerNetwork,OdysseyContainer,RedisContainer,InfluxContainer,WorkerContainer,PublisherContainer,MonitorContainer containerClass
    class OdysseyServer,OdysseyServices serverClass
    class SensorAPI,AdminAPI,MissionAPI,HealthAPI,SystemAPI,WSManager apiClass
    class Redis,InfluxDB storageClass
    class Worker,Publisher,Monitor processingClass
    class SharedLibs,SharedModels sharedClass

```

**Last Updated**: November 7, 2025  
**Version**: 1.0.0

## System Overview

The Odyssey Health Server is a distributed, high-performance health monitoring system designed for processing thousands of sensor data points per second. The system follows a microservices architecture with containerized components communicating via REST APIs and WebSocket streams.

## Key Components

### Core Services

- **Odyssey Server**: FastAPI-based main API server handling sensor ingestion, authentication, and real-time streaming
- **Redis**: Multi-purpose data store for message queuing, caching, and session management
- **InfluxDB**: Time-series database optimized for sensor data storage and historical analytics
- **Health Check Worker**: Distributed processing engine for real-time health check computations
- **Influx Publisher**: WebSocket subscriber that persists streaming data to InfluxDB
- **System Health Monitor**: Component health monitoring and alerting service

### Data Flow Architecture

1. **Data Ingestion**: External publishers send sensor data via HTTP POST to `/sensors` endpoint
2. **Queue Processing**: Sensor data queued in Redis for asynchronous processing
3. **Health Processing**: Workers discover active missions and process health checks against incoming data
4. **Result Caching**: Health check results cached in Redis with mission scoping
5. **Data Persistence**: Influx Publisher streams data to InfluxDB for historical storage
6. **Real-time Streaming**: WebSocket clients receive live sensor data and health updates

### Performance Characteristics

- **Throughput**: Thousands of sensor data points per second
- **Latency**: Sub-millisecond ingestion with real-time processing
- **Scalability**: Horizontal scaling via multiple health check worker replicas
- **Reliability**: Health checks and automatic service recovery
- **Observability**: Built-in performance metrics and system monitoring

### Security Model

- **JWT Authentication**: Publisher and manager authentication with RSA key validation
- **Configurable Security**: Per-service security enable/disable options
- **Network Isolation**: Services communicate within isolated Docker network
- **Non-root Containers**: All services run with minimal privileges

## Architecture Benefits

- **High Performance**: Async processing and optimized data flow for minimal latency
- **Scalability**: Independent service scaling based on load requirements
- **Reliability**: Service isolation prevents cascading failures
- **Maintainability**: Modular design with clear separation of concerns
- **Flexibility**: Support for multiple data publishers and configurable health checks
