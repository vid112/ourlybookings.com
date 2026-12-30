import type { AuthenticatedRequest } from "../auth/auth.types";
import { AdminController, normalizeSlug } from "./admin.controller";

describe("normalizeSlug", () => {
  it("normalizes mixed punctuation and whitespace", () => {
    expect(normalizeSlug("  New Delhi / VIP Profile  ")).toBe("new-delhi-vip-profile");
  });
});

describe("AdminController category images", () => {
  it("updates the category URL after the R2 service stores the image", async () => {
    const file = { buffer: Buffer.from("image"), mimetype: "image/webp", originalname: "image.webp", size: 5 };
    const secureUrl = "https://api.example.test/api/v1/public/media/image-1";
    const upload = jest.fn().mockResolvedValue({ id: "image-1", secureUrl });
    const update = jest.fn().mockResolvedValue({ id: "category-1", imageUrl: secureUrl });
    const controller = new AdminController({
      category: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({ id: "category-1", name: "Massage" }),
        update,
      },
    } as never, { upload } as never, { publish: jest.fn() } as never, {} as never);
    const request = { user: { id: "admin-1" } } as AuthenticatedRequest;

    await controller.uploadCategoryImage("category-1", file, request);

    expect(upload).toHaveBeenCalledWith(file, "Massage", "admin-1", "categories/category-1", "category");
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "category-1" }, data: { imageData: null, imageMimeType: null, imageUrl: secureUrl },
    }));
  });
});
