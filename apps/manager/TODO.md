Tickets:

1. Publishers are currently configured on the server in a config file, but to make it more user-friendly and intuitive, the sensor publisher configurations should be a part of the mission file and configured entirely via the manager UI. Most of this work is already done, but original server-side publisher config related code needs cleaned up to avoid confusion.

2. Add support for mission "tasks" which can be as simple as a one-line shell command, or scripts. If scripts, provide a way for files to be compressed and transferred to server reliably upon mission activation.

3. Create a demo mission that includes "tasks" which start and stop simulated data. This will make it incredibly easy and intuitive for the whole Odyssey Health pipeline to be setup, tested, and simulated.

4. Improve overall menu layouts and login flow. Everything currently works, but the aesthetics can be tweaked and improved.

5. If Odyssey Server restarts, do active missions resume? I believe so, but this needs to be tested and verified.

6.

- Make a quick start guide (markdown with screenshots) to discuss setup from checkout from git to publishing data and viewing results.
- Document server bootstrap procedure.
- JWT auth improvements:
  - Redirect properly
- Server can be configured to start missions on startup.
  - Missions scoped by manager:user
- Missions
- Improve Administration of Servers.
  - If manager isn't configured on server, still provide access to some of server's api calls for troubleshooting.
  - Involves removing jwt auth checks from server endpoints.
  - Must also update admin panel to display functionality even when not authenticated with server.
- Refine the Active Mission / Mission Control page
- Activating a Mission involves validating the mission configuration and then sending it to the Odyssey Health Servers via secure endpoint /activate-mission.
- Odyssey Server will need to perform work as well, such as validation, configuring for publishers, coordinating with HC Manager, etc.
  - Therefore, full confirmation of Odyssey Server activating mission will only come from checking server's /active-missions endpoint.
- If all Odyssey Servers confirm success, mission should be considered "Active".
- The Active Missions page should visually indicate each Odyssey Server in the header with a green color indicating it is active and healthy, based on health check status of container.
- Each server should have an icon beside it representing a drop-down menu.
- Upon clicking on the server's drop down menu toggle, it will display a server-specific menu, such as "Tail Sensors", "View logs", "Restart", etc.
- The Active Mission page will query the Health Check Manager at user's refresh rate and update Dashboards.

- Odyssey Server needs to receive mission.
- Store settings (needed to authenticate publishers)
- Forward settings to Health Check Manager to perform Health Checks.
- Upon success of running mission, update output to /active-missions.

- Health Check Manager receives mission.
- Updates set of Health Checks.
- Returns health check computations on endpoint /health-checks/[missionId]

- Publisher security should not be toggleable from UI. Only way to prevent unauthorized publishing at all times is via Odyssey Server ENV.

- Don't forget to implement frontend active-mission service tests.

- Admin User Administration still has "userGroup" bug.

Cleanup and better organize the server.js
Is bcrypt needed?
Use local domain type imports in backend sources instead of global barrel file. (Minor organizational preference.)

- Health Check type does not need groupId property.
- API service and repository code in backend can be better organized in @odyssey/shared as isolated Redis-backed clients, and this would allow integration testing of those clients to be conducted.

- If Redis goes down, Backend tries to reconnect 11 times quickly and then stops. There is no other way for backend to reconnect without restarting backend. Need to add exponential backoff delay and persist with the reconnect attempts.

\*\*\* Needs to be a /system/config page that displays all versions and env and config settings on all containers.

MISSION ACTIVATION

- Mission config should have HASH.

- Server receives mission by PUT to /active-missions/{hash} endpoint.
- Server stores active mission, keyed by hash, to set of active missions. Includes metadata along with activatedOn and activatedBy.`
- Server has /active-missions endpoint for GET which returns all active missions, scoped by user, and including metadata.
- Mission is deactivated by DELETE /active-missions/{hash}
- Other server-side containers async pull in active missions from Redis (queue or pull?)
- Other services begin work and publish computations back to Redis.
- Server has /health-checks/{hash} endpoint for obtaining all health checks for mission hash.

TASK RUNNER

- Eventually add new container for TaskRunner that runs longer running processes, such as shell scripts, etc.

SIMULATE MISSION

- Add capability to load a mission and then have Task Runners at each server simulate the publishers and publish data that aligns with the publisher configs.

VERSIONING

- Need a way of checking version numbers on containers and maintaining required minimums on releases.

INTERNAL HEALTH CHECKS

- Live network latency
- Processing Queue Sizes
