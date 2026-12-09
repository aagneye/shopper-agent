---
name: blueprint-create
tools: "@render/list_workspaces,@render/select_workspace,@render/get_selected_workspace,@render/list_blueprints,@render/create_blueprint,@render/plan_blueprint,@render/get_blueprint"
outward: true
---
Do only what is listed. Do not approve anything. Create nothing else.
1. Select the Render workspace "Aagneye's workspace" (id tea-d8t90nog4nts73d9vurg).
2. Call list_blueprints. If a Blueprint for https://github.com/aagneye/shopper-agent already exists, use it instead of creating another.
3. Otherwise call create_blueprint with repoUrl https://github.com/aagneye/shopper-agent, branch main, path render.yaml, name nearshelf, and autoSync false.
4. Call plan_blueprint for that Blueprint and report the plan word for word: every service with its name, type, plan and region, and every warning or error. Report the Blueprint id.
Never print a key or secret.
