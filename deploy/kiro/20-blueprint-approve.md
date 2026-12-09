---
name: blueprint-approve
tools: "@render/get_blueprint,@render/approve_blueprint,@render/list_services,@render/get_service"
outward: true
---
Do only what is listed. Create nothing else.
The Blueprint is named nearshelf and its id is exs-dccn5tuc6qcc73ea1li0 (list_blueprints does not show a Blueprint that is still waiting for its first approval, so do not call it).
1. Call get_blueprint for that id to find its latest planned sync.
2. Approve that sync with approve_blueprint.
3. Call list_services and report, for each of the seven new services, its name, type, plan, region, public URL and deploy status.
Never print a key or secret.
