---
name: blueprint-replan
tools: "@render/list_blueprints,@render/get_blueprint,@render/plan_blueprint"
outward: false
---
Do only what is listed. Approve nothing. Create nothing.
Call plan_blueprint for the Blueprint named nearshelf (id in deploy/production.json: exs-dccn5tuc6qcc73ea1li0) so it plans the latest commit of branch main.
Report the sync id, the commit sha, the planning outcome, every notice, and each service's name, runtime and plan.
Never print a key or secret.
