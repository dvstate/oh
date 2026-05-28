graph TD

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
        subgraph InfluxContainer["InfluxDB Container<br/>Port 8086"]
            InfluxDB[InfluxDB Database<br/>- Time-series Storage<br/>- Sensor Data Archive<br/>- Historical Analytics]
        end

         %% System Health Monitor Container
        subgraph MonitorContainer["System Health Monitor Container"]
            Monitor[System Monitor<br/>- Component Health<br/>- Performance Metrics<br/>- Alerting]
        end

        %% Health Check Worker Container
        subgraph WorkerContainer["Health Check Worker Container<br/>(2 Replicas)"]
            Worker[Health Check Worker<br/>- Mission Discovery<br/>- Rule Processing<br/>- Health Scoring<br/>- Result Caching]
        end

        %% Influx Publisher Container
        subgraph PublisherContainer["Influx Publisher Container"]
            Publisher[Influx Publisher<br/>- WebSocket Client<br/>- Data Transformation<br/>- Batch Processing]
        end



    end

    %% Internal Container Communications
    OdysseyServer -->|Redis Protocol<br/>Queue Operations<br/>Port 6379| Redis
    OdysseyServer -.->|WebSocket<br/>Real-time Stream<br/>Sensor Data| Publisher

    Worker -->|Redis Protocol<br/>Queue Processing<br/>Cache Updates<br/>Port 6379| Redis

    Publisher -->|HTTP API<br/>Batch Writes<br/>Port 8086| InfluxDB

    Monitor -->|HTTP Health Checks<br/>Component Status| OdysseyServer
    Monitor -->|Redis Protocol<br/>Status Updates<br/>Port 6379| Redis
    Monitor -->|HTTP API<br/>Database Health<br/>Port 8086| InfluxDB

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

    %% Data Flow Annotations
    Redis -.->|Sensor Queue<br/>FIFO Processing| Worker
    Worker -.->|Health Results<br/>Cached Results| Redis

    %% Beautiful, Accessible Color Styling
    classDef userClass fill:#E3F2FD,stroke:#1976D2,stroke-width:2px,color:#0D47A1
    classDef externalClass fill:#FFF3E0,stroke:#F57C00,stroke-width:2px,color:#E65100
    classDef containerClass fill:#E8F5E8,stroke:#388E3C,stroke-width:2px,color:#1B5E20
    classDef serverClass fill:#EDE7F6,stroke:#5E35B1,stroke-width:2px,color:#311B92
    classDef apiClass fill:#F3E5F5,stroke:#7B1FA2,stroke-width:2px,color:#4A148C
    classDef storageClass fill:#FFEBEE,stroke:#D32F2F,stroke-width:2px,color:#B71C1C
    classDef processingClass fill:#E0F2F1,stroke:#00796B,stroke-width:2px,color:#004D40
    classDef sharedClass fill:#E0F7FA,stroke:#0097A7,stroke-width:2px,color:#006064

    %% Apply Colors to Components
    class DataPub1,DataPub2,DataPubN,AdminUser,UIClient userClass
    class Internet networkClass
    class OdysseyContainer,RedisContainer,InfluxContainer,WorkerContainer,PublisherContainer,MonitorContainer containerClass
    class OdysseyServer,OdysseyServices serverClass
    class SensorAPI,AdminAPI,MissionAPI,HealthAPI,SystemAPI,WSManager apiClass
    class Redis,InfluxDB storageClass
    class Worker,Publisher,Monitor processingClass
