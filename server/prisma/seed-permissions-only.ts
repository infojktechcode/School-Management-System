// One-off: sync permission rows + role-permission links with ROLE_PERMISSIONS.
import { prisma } from '../src/config/prisma.js';
import { seedRolesAndPermissions } from './seeds/roles.js';

async function main() {
  await seedRolesAndPermissions(prisma);
  const [perms, links] = await Promise.all([
    prisma.permission.count(),
    prisma.rolePermission.count(),
  ]);
  console.log(`Permissions: ${perms}, role-permission links: ${links}`);
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
