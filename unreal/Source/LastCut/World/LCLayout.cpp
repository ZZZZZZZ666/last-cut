#include "LCLayout.h"
#include "Algo/Reverse.h"

namespace LC
{
	static TArray<FGoal> MakeGoals(EPlace Place)
	{
		TArray<FGoal> G;
		if (Place == EPlace::Home)
		{
			G.Add({TEXT("exit"), 3.37, 5.91, 3.37, 6.55, 1.2, {2.7, 0, 6.3, 4.05, 2.45, 6.6}});
			G.Add({TEXT("phone"), -1.57, 2.32, -1.6, 3.15, 0.5, {-2.85, 0, 2.74, -0.46, 0.75, 3.76}});
			G.Add({TEXT("bed"), -2.0, -1.65, -3.3, -1.65, 0.55, {-4.65, 0, -2.45, -2.48, 1.15, -0.84}});
		}
		else
		{
			G.Add({TEXT("home"), -8.34, 3.45, -8.34, 4.6, 1.2, {-8.95, 0, 4.3, -7.7, 2.5, 4.65}});
			G.Add({TEXT("shop"), 9.2, 2.55, 9.0, 4.2, 1.3, {8.0, 0, 3.5, 11.1, 3.0, 4.65}});
			G.Add({TEXT("board"), 1.1, -1.95, 1.1, -3.2, 1.45, {0.15, 0.85, -3.4, 2.05, 2.2, -3.05}});
			for (const FUnit& U : UNITS)
			{
				G.Add({U.Id, U.Cx + 0.2, 2.95, U.Cx + 0.55, 3.95, 1.35, {U.Cx - 0.65, 0, 3.55, U.Cx + 1.25, 2.3, 4.65}});
			}
		}
		return G;
	}

	const TArray<FGoal>& Goals(EPlace Place)
	{
		static const TArray<FGoal> Home = MakeGoals(EPlace::Home);
		static const TArray<FGoal> Street = MakeGoals(EPlace::Street);
		return Place == EPlace::Home ? Home : Street;
	}

	const FGoal* FindGoal(EPlace Place, const FString& Id)
	{
		return Goals(Place).FindByPredicate([&](const FGoal& G) { return G.Id == Id; });
	}

	static FBox2D R(double A, double B, double C, double D) { return FBox2D(FVector2D(A, B), FVector2D(C, D)); }

	const TArray<FBox2D>& Blockers(EPlace Place)
	{
		static const TArray<FBox2D> Home = {
			R(-3.99, 4.95, -0.1, 6.4), R(-2.92, 2.65, -0.38, 3.86), R(0.69, 5.9, 2.21, 6.5), R(-4.67, 2.32, -4.05, 4.45), R(-4.6, 0.15, -3.7, 1.05),
			R(4.02, 1.94, 4.66, 3.79), R(0.2, 5.35, 0.78, 5.9), R(2.12, 5.78, 2.72, 6.38), R(-4.7, -2.55, -2.45, -0.8), R(-4.7, -0.8, -4.1, -0.25),
			R(3.5, -2.55, 4.7, -1.17), R(2.88, -2.18, 3.5, -1.42), R(-1.3, -2.55, 1.05, -2.3)};
		static const TArray<FBox2D> Street = []
		{
			TArray<FBox2D> B;
			for (const FUnit& U : UNITS)
			{
				B.Add(R(U.Cx + 0.5, 3.65, U.Cx + 1.0, 4.25));
				B.Add(R(U.Cx - 1.6, 3.9, U.Cx - 1.0, 4.5));
				B.Add(R(U.Cx - 0.7, 4.2, U.Cx + 0.7, 4.6));
			}
			B.Append({R(-6.75, -3.65, -6.05, -2.95), R(-2.15, -3.65, -1.45, -2.95), R(3.65, -3.65, 4.35, -2.95), R(8.25, -3.65, 8.95, -2.95),
				R(-5.0, -3.55, -3.2, -3.0), R(1.85, -3.55, 3.65, -3.0), R(0.1, -3.45, 2.1, -3.05), R(-9.15, -3.65, -8.85, -3.35), R(6.15, -3.65, 6.45, -3.35),
				R(8.25, 3.65, 8.75, 4.15), R(9.9, 3.65, 11.05, 4.6), R(-2.75, 3.95, -1.45, 4.45), R(2.4, 3.9, 3.7, 4.4), R(-10.35, 4.3, -9.45, 4.6)});
			return B;
		}();
		return Place == EPlace::Home ? Home : Street;
	}

	FBox2D Limits(EPlace Place)
	{
		return Place == EPlace::Home ? R(-4.44, -2.29, 4.44, 6.28) : R(-9.9, -3.7, 10.6, 4.2);
	}

	bool Free(EPlace Place, double X, double Z)
	{
		const FBox2D L = Limits(Place);
		if (X < L.Min.X || X > L.Max.X || Z < L.Min.Y || Z > L.Max.Y) return false;
		for (const FBox2D& B : Blockers(Place))
		{
			if (X > B.Min.X - 0.1 && X < B.Max.X + 0.1 && Z > B.Min.Y - 0.1 && Z < B.Max.Y + 0.1) return false;
		}
		return true;
	}

	TArray<FVector2D> Route(EPlace Place, double PX, double PZ, double X, double Z)
	{
		const FBox2D L = Limits(Place);
		const double Cell = 0.18;
		const int32 W = FMath::CeilToInt((L.Max.X - L.Min.X) / Cell) + 1, H = FMath::CeilToInt((L.Max.Y - L.Min.Y) / Cell) + 1;
		auto GX = [&](int32 I) { return L.Min.X + (I % W) * Cell; };
		auto GZ = [&](int32 I) { return L.Min.Y + (I / W) * Cell; };
		const int32 Start = FMath::Clamp(FMath::RoundToInt((PX - L.Min.X) / Cell), 0, W - 1) + W * FMath::Clamp(FMath::RoundToInt((PZ - L.Min.Y) / Cell), 0, H - 1);
		TArray<int32> Queue = {Start};
		TArray<int32> Parents;
		Parents.Init(-1, W * H);
		Parents[Start] = Start;
		int32 End = Start;
		double Score = TNumericLimits<double>::Max();
		static const int32 Steps[8][2] = {{0, 1}, {1, 0}, {0, -1}, {-1, 0}, {1, 1}, {-1, 1}, {1, -1}, {-1, -1}};
		for (int32 K = 0; K < Queue.Num(); ++K)
		{
			const int32 At = Queue[K];
			const double AX = GX(At), AZ = GZ(At), Dist = FMath::Square(AX - X) + FMath::Square(AZ - Z);
			if (Dist < Score)
			{
				Score = Dist;
				End = At;
				if (Dist < Cell * Cell * 0.45) break;
			}
			for (const auto& S : Steps)
			{
				const int32 XX = (At % W) + S[0], ZZ = (At / W) + S[1], Index = XX + W * ZZ;
				if (XX < 0 || ZZ < 0 || XX >= W || ZZ >= H || Parents[Index] != -1) continue;
				if (!Free(Place, GX(Index), GZ(Index))) continue;
				if (S[0] && S[1] && (!Free(Place, GX(Index), AZ) || !Free(Place, AX, GZ(Index)))) continue;
				Parents[Index] = At;
				Queue.Add(Index);
			}
		}
		TArray<FVector2D> Path;
		if (Score > Cell * Cell * 3) return Path;
		for (int32 At = End; At != Start; At = Parents[At]) Path.Add(FVector2D(GX(At), GZ(At)));
		Algo::Reverse(Path);
		if (Free(Place, X, Z)) Path.Add(FVector2D(X, Z));
		return Path;
	}
}
