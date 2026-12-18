#include "LCWidgets.h"
#include "Components/BorderSlot.h"
#include "Blueprint/WidgetTree.h"
#include "Components/TextBlock.h"
#include "Components/Border.h"
#include "Components/VerticalBox.h"
#include "Components/VerticalBoxSlot.h"
#include "Components/HorizontalBox.h"
#include "Components/HorizontalBoxSlot.h"
#include "Components/Image.h"
#include "Components/SizeBox.h"
#include "Components/Overlay.h"
#include "Components/OverlaySlot.h"
#include "Components/Spacer.h"
#include "Components/ButtonSlot.h"
#include "Engine/Texture2D.h"
#include "Fonts/CompositeFont.h"
#include "Styling/CoreStyle.h"
#include "Misc/Paths.h"
#include "HAL/PlatformFileManager.h"

void ULCButton::Bind()
{
	OnClicked.AddUniqueDynamic(this, &ULCButton::HandleClicked);
}

void ULCButton::HandleClicked()
{
	if (Callback)
	{
		// Copy first: the callback may rebuild the panel and release this button.
		TFunction<void()> Fn = Callback;
		Fn();
	}
}

namespace LCUI
{
	FSlateFontInfo Font(int32 Size, bool bBold)
	{
		// Microsoft YaHei from Windows reads best for Chinese; fall back to the engine font (with CJK fallback).
		static TSharedPtr<FStandaloneCompositeFont> Composite;
		static bool bTried = false;
		if (!bTried)
		{
			bTried = true;
			const FString Dir = FPaths::Combine(FPlatformMisc::GetEnvironmentVariable(TEXT("WINDIR")), TEXT("Fonts"));
			const FString Regular = FPaths::Combine(Dir, TEXT("msyh.ttc")), Bold = FPaths::Combine(Dir, TEXT("msyhbd.ttc"));
			IPlatformFile& PF = FPlatformFileManager::Get().GetPlatformFile();
			if (PF.FileExists(*Regular))
			{
				Composite = MakeShared<FStandaloneCompositeFont>(TEXT("Regular"), Regular, EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
				Composite->DefaultTypeface.AppendFont(TEXT("Bold"), PF.FileExists(*Bold) ? Bold : Regular, EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
			}
		}
		if (Composite.IsValid())
		{
			return FSlateFontInfo(StaticCastSharedPtr<const FCompositeFont>(Composite), Size * 0.75f, bBold ? TEXT("Bold") : TEXT("Regular"));
		}
		return FCoreStyle::GetDefaultFontStyle(bBold ? "Bold" : "Regular", FMath::RoundToInt(Size * 0.75f));
	}

	FSlateBrush Rounded(const FLinearColor& Color, float Radius)
	{
		FSlateBrush B;
		B.DrawAs = ESlateBrushDrawType::RoundedBox;
		B.TintColor = FSlateColor(Color);
		B.OutlineSettings = FSlateBrushOutlineSettings(FVector4(Radius, Radius, Radius, Radius));
		B.OutlineSettings.RoundingType = ESlateBrushRoundingType::FixedRadius;
		return B;
	}

	UTextBlock* FBuilder::Text(const FString& S, int32 Size, const FLinearColor& Color, bool bBold, bool bWrap) const
	{
		UTextBlock* T = Tree->ConstructWidget<UTextBlock>();
		T->SetText(FText::FromString(S));
		T->SetFont(Font(Size, bBold));
		T->SetColorAndOpacity(FSlateColor(Color));
		T->SetAutoWrapText(bWrap);
		return T;
	}

	UBorder* FBuilder::Box(UWidget* Content, const FLinearColor& Color, float Radius, const FMargin& Pad) const
	{
		UBorder* B = Tree->ConstructWidget<UBorder>();
		B->SetBrush(Rounded(Color, Radius));
		B->SetPadding(Pad);
		if (Content) B->SetContent(Content);
		return B;
	}

	UVerticalBox* FBuilder::VBox() const { return Tree->ConstructWidget<UVerticalBox>(); }
	UHorizontalBox* FBuilder::HBox() const { return Tree->ConstructWidget<UHorizontalBox>(); }

	ULCButton* FBuilder::ButtonWith(UWidget* Content, TFunction<void()> OnClick, const FLinearColor& Bg, bool bEnabled, float Radius) const
	{
		ULCButton* B = Tree->ConstructWidget<ULCButton>();
		FButtonStyle Style;
		const FLinearColor Off = FLinearColor::LerpUsingHSV(Bg, FLinearColor(0.75f, 0.75f, 0.75f), 0.65f);
		Style.SetNormal(Rounded(Bg, Radius));
		Style.SetHovered(Rounded(Bg * 1.12f, Radius));
		Style.SetPressed(Rounded(Bg * 0.85f, Radius));
		Style.SetDisabled(Rounded(Off, Radius));
		Style.SetNormalPadding(FMargin(0));
		Style.SetPressedPadding(FMargin(0));
		B->SetStyle(Style);
		B->SetContent(Content);
		if (UButtonSlot* S = Cast<UButtonSlot>(Content->Slot))
		{
			S->SetPadding(FMargin(0));
			S->SetHorizontalAlignment(HAlign_Fill);
			S->SetVerticalAlignment(VAlign_Fill);
		}
		B->SetIsEnabled(bEnabled);
		B->Callback = MoveTemp(OnClick);
		B->Bind();
		return B;
	}

	ULCButton* FBuilder::Button(const FString& Label, TFunction<void()> OnClick, const FLinearColor& Bg, const FLinearColor& Fg, bool bEnabled, int32 Size) const
	{
		UTextBlock* T = Text(Label, Size, bEnabled ? Fg : FLinearColor(0.45f, 0.45f, 0.45f), true, false);
		T->SetJustification(ETextJustify::Center);
		UBorder* Pad = Box(T, FLinearColor::Transparent, 0, FMargin(16, 9));
		if (UBorderSlot* BS = Cast<UBorderSlot>(T->Slot)) BS->SetHorizontalAlignment(HAlign_Center);
		return ButtonWith(Pad, MoveTemp(OnClick), Bg, bEnabled);
	}

	UWidget* FBuilder::Image(UTexture2D* Texture, float W, float H) const
	{
		USizeBox* S = Tree->ConstructWidget<USizeBox>();
		S->SetWidthOverride(W);
		S->SetHeightOverride(H);
		if (Texture)
		{
			UImage* I = Tree->ConstructWidget<UImage>();
			I->SetBrushFromTexture(Texture, false);
			S->SetContent(I);
		}
		return S;
	}

	UWidget* FBuilder::Bar(float Fraction, const FLinearColor& Fill, float Height, const FLinearColor& Back) const
	{
		// A rounded track with a fill; built from a horizontal box with proportional slots.
		UHorizontalBox* H = HBox();
		const float F = FMath::Clamp(Fraction, 0.f, 1.f);
		USizeBox* S = Tree->ConstructWidget<USizeBox>();
		S->SetHeightOverride(Height);
		UBorder* FillBox = Box(nullptr, Fill, Height / 2, FMargin(0));
		UBorder* Rest = Box(nullptr, FLinearColor::Transparent, 0, FMargin(0));
		UHorizontalBoxSlot* A = H->AddChildToHorizontalBox(FillBox);
		A->SetSize(FSlateChildSize(ESlateSizeRule::Fill));
		A->SetSize(FSlateChildSize(ESlateSizeRule::Fill));
		FSlateChildSize SA(ESlateSizeRule::Fill); SA.Value = FMath::Max(F, 0.0001f);
		A->SetSize(SA);
		UHorizontalBoxSlot* B = H->AddChildToHorizontalBox(Rest);
		FSlateChildSize SB(ESlateSizeRule::Fill); SB.Value = FMath::Max(1.f - F, 0.0001f);
		B->SetSize(SB);
		UBorder* Track = Box(H, Back, Height / 2, FMargin(0));
		S->SetContent(Track);
		return S;
	}

	UWidget* FBuilder::Spacer(float H) const
	{
		USpacer* S = Tree->ConstructWidget<USpacer>();
		S->SetSize(FVector2D(1, H));
		return S;
	}

	UWidget* FBuilder::Add(UVerticalBox* Box, UWidget* Child, const FMargin& Pad)
	{
		UVerticalBoxSlot* S = Box->AddChildToVerticalBox(Child);
		S->SetPadding(Pad);
		S->SetHorizontalAlignment(HAlign_Fill);
		return Child;
	}

	UWidget* FBuilder::AddH(UHorizontalBox* Box, UWidget* Child, const FMargin& Pad, bool bFill)
	{
		UHorizontalBoxSlot* S = Box->AddChildToHorizontalBox(Child);
		S->SetPadding(Pad);
		S->SetVerticalAlignment(VAlign_Center);
		if (bFill) S->SetSize(FSlateChildSize(ESlateSizeRule::Fill));
		return Child;
	}
}
