# Project Brief

## Overview

This project is a distributed health monitoring system where each component runs in its own container and communicates with other components via REST APIs. The system is designed for scalability and modularity, allowing individual services to be developed, deployed, and maintained independently.

## Core Requirements

### Architecture

- **Distributed System**: Multiple containerized components
- **Communication**: REST APIs between services
- **Containerization**: Each component runs in its own Docker container
- **Development Environment**: VS Code Dev Containers for consistent development

#### Odyssey Health Network

The Odyssey Health Network should be highly scalable and configurable.

In its simplest form, it can consist of the following minimal components:

- One Odyssey Health Server instance for API.
- One Redis instance for key-value store, cache, message queuing, and authentication.
- One InfluxDB instance for time series database.
- One Health Check Manager instance for managing health check computation work.
- One or more Health Check Worker instances for performing health check computation work.

Data Publishers publish data to an Odyssey Server API.

- Publisher config on Odyssey Server includes:
  - publisher_id
  - Description of what is being published.
  - Allowed sensor_id strings.
  - Publisher's public key for verifying JWT tokens with data.

Example Publisher Configuration:
{
"id": "string",
"name": "string",
"description": "string",
"sensorIds": "string[]",
"publicKey": "string"
}

There can exist other Odyssey Server instances, each with its own Redis and Influx and Health Check Manager instances.
These other groups of Odyssey Health Servers can be monitored and administered remotely.

Security Design Decisions:

- Each Odyssey Health Server group is configured locally with the Odyssey Health Manager's public key. THIS KEY CANNOT BE TRANSMITTED FROM THE MANAGER TO THE ODYSSEY SERVER! IT MUST BE SPECIFIED IN LOCAL CONFIG!
- The Odyssey Health Manager can remotely administer Odyssey Server instances via the Odyssey Server API using JWT tokens to authenticate and authorize the API calls.
- API should cache JWTs after first receipt to prevent computational load of checking every request.
- Web Socket publishers should send JWT initially and be authorized for remainder of connection.
- Publisher Security can be Enabled/Disabled at Odyssey Server.
- API Security can be Enabled/Disabled at Odyssey Server.

Example Managers Configuration on Odyssey Server:
{
"id": "manager",
"publicKey": "string"
}

##### Odyssey Health Manager

The Odyssey Health Manager is a separate and optional tool used for managing and monitoring one or many Odyssey Health Servers. It should never be a required tool or a dependency of the Odyssey Health Server. The Odyssey Health Server should always be able to be configured standalone and operate and perform health checks on its own without any use of the Odyssey Health Manager.

It is comprised of:

- The Odyssey Health Manager container which provides a web-based UI written using Astro/React.
- A dedicated Redis instance for storing and persisting user information and mission configurations.

The Odyssey Health Manager has an id string assigned to it, assigned by ENV, defaults to "manager". Useful only for situations where multiple manager instances are needed, which should be very rare since the manager allows many concurrent users.

User groups:

- Admin
  - Can change settings on Odyssey Servers. (Publisher configs, etc.)
  - Can view and administer other users.
  - Can view and administer all Health Checks on all Odyssey Servers.
- TrustedUser
  - Can install Health Checks on Odyssey Servers.
  - Can create dashboards and view data.
- ReadOnly
  - Can create dashboards and view data.

##### Missions

A Odyssey Health "Mission" is a collection of configuration settings specifying:

- Name of Mission
- Version of Mission
- Last Update Time
- A list of Odyssey Health Servers that apply to the Mission.
- Health Checks (Configured health checks, organized into logical groups)
- Dashboards (Configured views of Health Checks that apply to the Mission.)

Since Health Checks will be defined by different users and in different missions, Health Check definitions need to be scoped on Odyssey Servers by user and then by mission (e.g., username:missionId:healthCheckId).

Odyssey Servers should only be processing Health Checks for ACTIVE Missions. There can be multiple ACTIVE Missions at once.

There must be an easy way to export/import missions.

#### Components that Make Up the Odyssey Health System

##### Odyssey Server

The Odyssey Server component runs in its own docker container and provides a REST API over HTTP. The API provides endpoints for publishing sensor data and CRUD operations for configuring server settings.

The Odyssey Server API must be extremely performant, asynchronous, and reliable. It must handle thousands of API calls per second without any latency. This is CRITICAL.

The Odyssey Server API should probably be implemented using Python and FastAPI.

Other systems (clients) may subscribe to the sensor data stream by opening a WebSocket connection with the Odyssey Server. JSON messages should be used to carry the data, but if there is an easy and performant methodology for serializing and deserializing the JSON messages being transmitted and received, we can implement that capability as well. Speed and low-latency are more important than bandwidth usage, however.

One of the API endpoints should provide system details that a Odyssey Health client needs to know, such as:

- Health Check Stream Endpoint IP and Port

The client could then open a web socket connection to that advertised endpoint and receive a stream of live health check computations immediately after they are calculated on incoming data.

###### API Endpoints

/sensors - HTTP POST to publish sensor data.

###### Incoming Sensor Data Format

All incoming sensor data being published to the Odyssey Server should be in the following JSON format:

```
{
    "SensorId": "engine_rpm",
    "Time": "1981-05-13T15:30:27.123456Z",
    "Tags": {
        "uxv_id": "black",
        "engine_id": "port"
    },
    "Fields": {
        "rpm": 3450
    }
}
```

###### Self-Health Monitoring

1. The internal processing times for all incoming requests need to be calculated continuously and recorded in memory for performance monitoring purposes. The timestamp that the incoming data was supposedly published must be compared with the current system time. Assuming the system clocks are synchronized, the time difference represents the network and processing latency with the sensor publisher. This latency time needs to be continuously monitored and recorded in memory.
2. The outgoing sensor data to subscribers over the Odyssey Server's web socket stream needs to be monitored for latency as well. This can be accomplished by sending a PING message to the subscriber periodically and expecting a PONG response. The Odyssey Server should calculate the time between PING and PONG messages to calculate round trip latency with that subscriber, and it should track these times in memory as well.
3. The system needs a protocol of checking versions of each individual component to make sure they are all up-to-date. An API endpoint needs exposed on each component for obtaining version information (/version).

##### Influx Publisher

The Influx Publisher component runs in its own docker container. On startup, it reads an internal array of configured Odyssey Server URLs, and tries to open a websocket connection to each to subscribe to sensor data. It then publishes all incoming sensor data to a configured InfluxDB instance.

##### Health Check Worker

The Health Check Worker is another component that runs within its own docker container. There can be many instances of Health Check Worker running concurrently or even remotely to perform health check computations on incoming sensor data. Each Health Check Worker instance performs a single task. It processes unprocessed sensor data found on Redis according to user-configured health check criteria to update the health score for each health check. The resulting health score is cached back to Redis for the health check id.

##### Health Check Manager

EDIT: Changing role of Health Check Manager. No public API. Health Checks should be obtained from Odyssey Server.

The Health Check Manager is another component that runs within its own docker container. This is the server that most Odyssey Health UIs will be interacting with the most during normal operation, so we want it to be a separate container isolated from the critical sensor data streams on the Odyssey Health Server container.

It's purpose is to expose an HTTP API for Odyssey Health UI clients to obtain the latest set of health check computation data.

We could potentially also provide a web socket for streaming live health check computations, but that may consume more bandwidth than desired. A periodic polling would probably save significant bandwidth, but this assumption can be tested in the future.

Health Check schema:

```
{
  "id": "string",
  "type": "PERCENT|BOOL|SCORE",
  "prettyName": "string",
  "prettyDesc": "string",
  "defaultValue": "any",
  "scoringMethod": "AS_REPORTED|RULE_BASED",
  "scoringCriteria": [
    {
      "sensorId": "string",
      "fieldId": "string",
      "tagValues": {},
      "rule": "LessThan|GreaterThan|EqualTo|NotEqualTo|AgeOlderThan",
      "criteria": "string",
      "healthValue": "any"
    }
  ],
  "groupId": "string"
}
```

### Current Status

- ✅ Development environment established
- ✅ Devcontainer configuration completed
- ⏳ System architecture design (pending)
- ⏳ Individual service implementation (pending)

## Project Goals

1. **Phase 1 (COMPLETED)**: Establish project structure and development environment
2. **Phase 2 (NEXT)**: Define system architecture and component design
3. **Phase 3 (FUTURE)**: Implement individual services
4. **Phase 4 (FUTURE)**: Integrate services with REST API communication
5. **Phase 5 (FUTURE)**: Testing and deployment configuration
