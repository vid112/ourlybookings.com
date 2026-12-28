import { IsIn, IsOptional } from "class-validator";
import { IsString, Length } from "class-validator";

export class LocalUploadDto {
  @IsOptional()
  @IsIn(["image", "payment", "banner"])
  kind?: string;

  @IsString()
  @Length(3, 160)
  altText!: string;
}
