import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const prisma = new PrismaClient();
async function main(){
  const passwordHash = await bcrypt.hash('Demo12345!', 12);
  const [alex,maria] = await Promise.all([
    prisma.user.upsert({where:{username:'alex'}, update:{}, create:{username:'alex',passwordHash,avatar:'avatar-01'}}),
    prisma.user.upsert({where:{username:'maria'}, update:{}, create:{username:'maria',passwordHash,avatar:'avatar-02'}})
  ]);
  await prisma.friendship.upsert({where:{userId_friendId:{userId:alex.id,friendId:maria.id}}, update:{}, create:{userId:alex.id,friendId:maria.id}});
  await prisma.friendship.upsert({where:{userId_friendId:{userId:maria.id,friendId:alex.id}}, update:{}, create:{userId:maria.id,friendId:alex.id}});
  console.log('Seeded demo users: alex / Demo12345!, maria / Demo12345!');
}
main().finally(()=>prisma.$disconnect());
