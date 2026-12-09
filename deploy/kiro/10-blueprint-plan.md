---
name: blueprint-plan
tools: "@render/get_selected_workspace,@render/select_workspace,@render/plan_blueprint,@render/list_workspaces"
outward: false
---
Do only what is listed. Create nothing.
1. Make sure the Render workspace "Aagneye's workspace" is selected.
2. Call plan_blueprint for the repository https://github.com/aagneye/shopper-agent, branch main, file render.yaml.
3. Report what Render says it would create (each service name, type, plan and region) and every warning or error, word for word.
Never print a key or secret.
