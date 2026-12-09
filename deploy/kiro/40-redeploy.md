---
name: redeploy
tools: "@render/list_services,@render/trigger_deploy,@render/list_deploys,@render/get_deploy"
outward: true
---
Do only what is listed. Create nothing else.
Services are on Render in the workspace "Aagneye's workspace". Call list_services to find the seven services named nearshelf-6ksw, shanti-medical-6ksw, night-owl-pharmacy-6ksw, jeevan-chemist-6ksw, bharat-auto-spares-6ksw, speedline-moto-parts-6ksw and vayu-parts-catalogue-6ksw.
For each, call trigger_deploy for the latest commit of its branch (do not clear the build cache), then report the deploy id and its status.
Never print a key or secret.
