---
name: deploy-status
tools: "@render/list_services,@render/get_service,@render/list_deploys,@render/get_deploy,@render/list_logs"
outward: false
---
Reading only. Do not trigger or change anything.
For each of the seven services created from the "nearshelf" Blueprint (nearshelf, shanti-medical, night-owl-pharmacy, jeevan-chemist, bharat-auto-spares, speedline-moto-parts, vayu-parts-catalogue), report its public URL and the status of its latest deploy. For any deploy that failed, report the last 30 log lines.
Never print a key or secret.
