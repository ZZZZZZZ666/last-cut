#pragma once

#include "CoreMinimal.h"
#include "Components/Button.h"
#include "Fonts/SlateFontInfo.h"
#include "LCWidgets.generated.h"

class UWidgetTree;
class UTextBlock;
class UBorder;
class UWidget;
class UVerticalBox;
class UHorizontalBox;
class UTexture2D;

// A button that calls a C++ lambda, so rows of buttons can be built in code (like the web build's innerHTML).
UCLASS()
class LASTCUT_API ULCButton : public UButton
{
	GENERATED_BODY()
public:
	TFunction<void()> Callback;
	void Bind();
private:
	UFUNCTION() void HandleClicked();
};

namespace LCUI
{
	// Palette, close to dist/game.css.
	inline const FLinearColor Ink = FLinearColor::FromSRGBColor(FColor(0x2a, 0x24, 0x20));
	inline const FLinearColor Muted = FLinearColor::FromSRGBColor(FColor(0x8a, 0x80, 0x76));
	inline const FLinearColor Red = FLinearColor::FromSRGBColor(FColor(0xe0, 0x32, 0x2b));
	inline const FLinearColor RedSoft = FLinearColor::FromSRGBColor(FColor(0xfd, 0xec, 0xe8));
	inline const FLinearColor Gold = FLinearColor::FromSRGBColor(FColor(0xf2, 0xc1, 0x4e));
	inline const FLinearColor Green = FLinearColor::FromSRGBColor(FColor(0x3f, 0x8f, 0x5b));
	inline const FLinearColor Paper = FLinearColor::FromSRGBColor(FColor(0xff, 0xfb, 0xf5));
	inline const FLinearColor Card = FLinearColor::White;
	inline const FLinearColor Line = FLinearColor::FromSRGBColor(FColor(0xee, 0xe6, 0xdc));
	inline const FLinearColor Glass = FLinearColor(0.02f, 0.02f, 0.025f, 0.62f);
	inline const FLinearColor White = FLinearColor::White;

	FSlateFontInfo Font(int32 Size, bool bBold = false);
	FSlateBrush Rounded(const FLinearColor& Color, float Radius);

	struct FBuilder
	{
		UWidgetTree* Tree = nullptr;

		UTextBlock* Text(const FString& S, int32 Size = 15, const FLinearColor& Color = Ink, bool bBold = false, bool bWrap = true) const;
		UBorder* Box(UWidget* Content, const FLinearColor& Color, float Radius = 12.f, const FMargin& Pad = FMargin(14, 10)) const;
		UVerticalBox* VBox() const;
		UHorizontalBox* HBox() const;
		ULCButton* Button(const FString& Label, TFunction<void()> OnClick, const FLinearColor& Bg = Red, const FLinearColor& Fg = White, bool bEnabled = true, int32 Size = 15) const;
		ULCButton* ButtonWith(UWidget* Content, TFunction<void()> OnClick, const FLinearColor& Bg, bool bEnabled = true, float Radius = 12.f) const;
		UWidget* Image(UTexture2D* Texture, float W, float H) const;
		UWidget* Bar(float Fraction, const FLinearColor& Fill, float Height = 8.f, const FLinearColor& Back = Line) const;
		UWidget* Spacer(float H) const;
		// Adds Child to a vertical / horizontal box with padding; returns the child.
		static UWidget* Add(UVerticalBox* Box, UWidget* Child, const FMargin& Pad = FMargin(0, 0, 0, 8));
		static UWidget* AddH(UHorizontalBox* Box, UWidget* Child, const FMargin& Pad = FMargin(0, 0, 8, 0), bool bFill = false);
	};
}
