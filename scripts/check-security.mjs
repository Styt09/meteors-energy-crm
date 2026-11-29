import { readFileSync } from 'node:fs';

const source = readFileSync('src/index.ts', 'utf8');
const workflow = readFileSync('.github/workflows/security-checks.yml', 'utf8');
const checks = [
  ['salesperson leads are scoped to assignee', /resource==='leads'\)\{sql\+=' WHERE assigned_to=\?';binds\.push\(user\.id\)/],
  ['salesperson follow-ups are scoped to assignee', /resource==='followups'\)\{sql\+=' WHERE assigned_to=\?';binds\.push\(user\.id\)/],
  ['salesperson lead creation assigns current user', /user\.role==='salesperson'&&resource==='leads'\)b\.assigned_to=user\.id/],
  ['update returns 404 for missing records', /if\(!Number\(result\.meta\.changes\|\|0\)\)return jsonError\(c,'Record not found',404\)/],
  ['upload validates file signature', /validFileSignature\(file\)/],
  ['CI has read-only repository permission', /permissions:\\n  contents: read/],
  ['CI runs existing and security checks', /npm run check/],
  ['CI audits high severity dependency issues', /npm audit --audit-level=high/]
];
let failures = 0;
for (const [label, pattern] of checks) {
  const ok = pattern.test(label.startsWith('CI') ? workflow : source);
  console.log((ok ? 'PASS ' : 'FAIL ') + label);
  if (!ok) failures++;
}
if (failures) process.exitCode = 1;
else console.log('CRM security regression source checks passed.');
