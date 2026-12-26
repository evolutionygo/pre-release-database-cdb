--DTインフェルニティ・ナイトメア
local s,id,o=GetID()
function s.initial_effect(c)
	aux.AddSynchroProcedure(c,aux.FilterBoolFunction(Card.IsAttribute,ATTRIBUTE_DARK),aux.NonTuner(nil),1,1)
	c:EnableReviveLimit()
	--limit
	local e0=Effect.CreateEffect(c)
	e0:SetType(EFFECT_TYPE_SINGLE)
	e0:SetProperty(EFFECT_FLAG_CANNOT_DISABLE+EFFECT_FLAG_UNCOPYABLE)
	e0:SetCode(EFFECT_SPSUMMON_CONDITION)
	e0:SetValue(s.splimit)
	c:RegisterEffect(e0)
	--release
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,1))
	e1:SetType(EFFECT_TYPE_FIELD)
	e1:SetCode(EFFECT_SPSUMMON_PROC)
	e1:SetProperty(EFFECT_FLAG_CANNOT_DISABLE+EFFECT_FLAG_UNCOPYABLE)
	e1:SetRange(LOCATION_EXTRA)
	e1:SetCondition(s.sprcon)
	e1:SetTarget(s.sprtg)
	e1:SetOperation(s.sprop)
	c:RegisterEffect(e1)
	--synchro summon
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,0))
	e2:SetCategory(CATEGORY_RELEASE+CATEGORY_SPECIAL_SUMMON)
	e2:SetType(EFFECT_TYPE_QUICK_O)
	e2:SetCode(EVENT_FREE_CHAIN)
	e2:SetRange(LOCATION_MZONE)
	e2:SetHintTiming(0,TIMINGS_CHECK_MONSTER+TIMING_END_PHASE)
	e2:SetCountLimit(1)
	e2:SetCondition(s.spcon)
	e2:SetTarget(s.sptg)
	e2:SetOperation(s.spop)
	c:RegisterEffect(e2)
end
function s.splimit(e,se,sp,st)
	if e:GetHandler():IsLocation(LOCATION_EXTRA) then
		return aux.synlimit(e,se,sp,st)
	end
	return true
end
function s.sprfilter(c)
	return c:IsFaceup() and c:IsSetCard(0x2f4) and c:IsType(TYPE_MONSTER) and c:IsReleasable(REASON_SPSUMMON)
end
function s.exreleasefilter(c)
	return c:IsHasEffect(EFFECT_EXTRA_RELEASE)
end
function s.getsprg(tp)
	local rg=Duel.GetReleaseGroup(tp,false,REASON_SPSUMMON)
	return rg:Filter(s.sprfilter,nil),rg:Filter(s.exreleasefilter,nil)
end
function s.sprcheck(g,tp,sc,exg)
	return Duel.GetLocationCountFromEx(tp,tp,g,sc)>0
		and g:FilterCount(s.exreleasefilter,nil)==exg:GetCount()
end
function s.sprcon(e,c)
	if c==nil then return true end
	local tp=c:GetControler()
	local g,exg=s.getsprg(tp)
	return g:CheckSubGroup(s.sprcheck,2,2,tp,c,exg)
end
function s.sprtg(e,tp,eg,ep,ev,re,r,rp,chk,c)
	local g,exg=s.getsprg(tp)
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_RELEASE)
	local sg=g:SelectSubGroup(tp,s.sprcheck,true,2,2,tp,c,exg)
	if sg then
		sg:KeepAlive()
		e:SetLabelObject(sg)
		return true
	else return false end
end
function s.sprop(e,tp,eg,ep,ev,re,r,rp,c)
	local g=e:GetLabelObject()
	Duel.Release(g,REASON_SPSUMMON)
	g:DeleteGroup()
end
function s.spcon(e,tp,eg,ep,ev,re,r,rp)
	return Duel.GetFieldGroupCount(tp,LOCATION_HAND,0)==0
end
function s.rlfilter(c,e,tp,ec)
	return c:IsFaceup() and not c:IsType(TYPE_TUNER) and c:IsLevelAbove(1) and ec:GetLevel()>c:GetLevel()
		and c:IsReleasable(REASON_EFFECT)
		and Duel.IsExistingMatchingCard(s.syfilter,tp,LOCATION_EXTRA,0,1,nil,e,tp,ec:GetLevel()-c:GetLevel(),Group.FromCards(c,ec))
end
function s.syfilter(c,e,tp,lv,sg)
	return c:IsLevel(lv) and c:IsType(TYPE_SYNCHRO) and c:IsAttribute(ATTRIBUTE_DARK)
		and Duel.GetLocationCountFromEx(tp,tp,sg,c)>0
		and c:IsCanBeSpecialSummoned(e,SUMMON_TYPE_SYNCHRO,tp,false,false)
end
function s.getrlg(e,tp,ec)
	local rg=Duel.GetReleaseGroup(tp,false,REASON_EFFECT)
	local exg=rg:Filter(s.exreleasefilter,nil)
	if exg:GetCount()>0 then
		return exg:Filter(s.rlfilter,nil,e,tp,ec)
	end
	return rg:Filter(s.rlfilter,nil,e,tp,ec)
end
function s.sptg(e,tp,eg,ep,ev,re,r,rp,chk)
	local c=e:GetHandler()
	if chk==0 then return c:IsReleasable(REASON_EFFECT)
		and aux.MustMaterialCheck(nil,tp,EFFECT_MUST_BE_SMATERIAL)
		and s.getrlg(e,tp,c):GetCount()>0 end
	Duel.SetOperationInfo(0,CATEGORY_RELEASE,nil,2,tp,LOCATION_MZONE)
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,1,tp,LOCATION_EXTRA)
end
function s.spop(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	if not c:IsRelateToChain() or not c:IsFaceup() or not c:IsReleasable(REASON_EFFECT) then return end
	if not aux.MustMaterialCheck(nil,tp,EFFECT_MUST_BE_SMATERIAL) then return end
	local rg=s.getrlg(e,tp,c)
	if rg:GetCount()==0 then return end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_RELEASE)
	local sg=rg:Select(tp,1,1,nil)
	local tc=sg:GetFirst()
	if not tc then return end
	Duel.HintSelection(sg)
	local lv=c:GetLevel()-tc:GetLevel()
	if Duel.Release(Group.FromCards(c,tc),REASON_EFFECT)==2 then
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_SPSUMMON)
		local sc=Duel.SelectMatchingCard(tp,s.syfilter,tp,LOCATION_EXTRA,0,1,1,nil,e,tp,lv,nil):GetFirst()
		if sc then
			sc:SetMaterial(nil)
			if Duel.SpecialSummon(sc,SUMMON_TYPE_SYNCHRO,tp,tp,false,false,POS_FACEUP)>0 then
				sc:CompleteProcedure()
			end
		end
	end
end
