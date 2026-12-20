import { prisma } from "../../../../../packages/database/src/client";
import { createAddressDTO, deleteAddressDTO } from "./users.types";

//admin use only
export async function getUserSummary(){
    return await prisma.$transaction(async (tx) => {
        const totalAccounts = await tx.user.count();
        const suspendedRegisteries = await tx.user.count({
            where : {
                isVerified : false
            }
        });

        return {
            totalAccounts,
            suspendedRegisteries
        }
    })
};

//admin use only
export async function getAllUsers() {
    // Never return password hashes or reset/verification tokens to the dashboard.
    return await prisma.user.findMany({
        select : {
            id : true,
            name : true,
            email : true,
            phone : true,
            role : true,
            isVerified : true,
            createdAt : true,
            cart : { select : { id : true, items : { select : { id : true, quantity : true, variantId : true } } } },
            _count : { select : { orders : true } }
        },
        orderBy : { createdAt : "desc" }
    });
};


//user use only
export async function getAddressesByUserId(userId : string){
    return await prisma.address.findMany({
        where : {
            userId : userId,
            isDeleted : false
        }
    });
};

export async function findAddressByIdAndUser(addressId : string , userId : string) {
  return await prisma.address.findFirst({
    where : {
      userId,
      id : addressId,
      isDeleted : false
    }
  })
}

//user only
export async function createAddressById(payload : createAddressDTO) {
    return await prisma.address.create({
        data : {
            fullName : payload.fullName as string,
            line1 : payload.line1 as string,
            phone : payload.phone as string,
            postalCode : payload.postalCode,
            isDefault : payload.isDefault as boolean,
            line2 : payload.line2 ? payload.line2 as string : "",
            userId : payload.userId as string,
            
        }
    })
};

export async function deleteAddressById(payload: deleteAddressDTO) {
  return prisma.$transaction(async (tx) => {
    // Soft delete — scoped to the owner so one customer can never delete another's address.
    const deleted = await tx.address.updateMany({
      where: {
        id: payload.id,
        userId: payload.userId,
        isDeleted: false,
      },
      data: {
        isDeleted: true,
      },
    });
    if (deleted.count !== 1) {
      throw new Error("Address not found");
    }

    // Remove default from all active addresses
    await tx.address.updateMany({
      where: {
        userId: payload.userId,
        isDeleted: false,
      },
      data: {
        isDefault: false,
      },
    });

    // Find the newest active address
    const lastAddress = await tx.address.findFirst({
      where: {
        userId: payload.userId,
        isDeleted: false,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // Make it the default
    if (lastAddress) {
      await tx.address.update({
        where: {
          id: lastAddress.id,
        },
        data: {
          isDefault: true,
        },
      });
    }
  });
}

