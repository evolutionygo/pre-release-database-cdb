--ピィニャ・サークル
local s,id,o=GetID()
function s.initial_effect(c)
	aux.AddCodeList(c,101308115)
	--token
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_SPECIAL_SUMMON+CATEGORY_TOKEN)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetProperty(EFFECT_FLAG_CARD_TARGET)
	e1:SetHintTiming(0,TIMINGS_CHECK_MONSTER+TIMING_END_PHASE)
	e1:SetCountLimit(1,id)
	e1:SetTarget(s.tktg)
	e1:SetOperation(s.tkop)
	c:RegisterEffect(e1)
	--fusion
	if FusionSpell then
		local e2=FusionSpell.CreateSummonEffect(c,{
			fusfilter=s.fs_fusfilter,
			fusion_spell_matfilter=s.fs_matfilter,
			pre_select_mat_location=LOCATION_MZONE,
			pre_select_mat_opponent_location=LOCATION_MZONE,
			additional_fcheck=s.fs_fcheck
		})
		e2:SetDescription(aux.Stringid(id,1))
		e2:SetCategory(CATEGORY_SPECIAL_SUMMON+CATEGORY_FUSION_SUMMON)
		e2:SetType(EFFECT_TYPE_IGNITION)
		e2:SetRange(LOCATION_GRAVE)
		e2:SetCountLimit(1,id+o)
		e2:SetCost(aux.bfgcost)
		c:RegisterEffect(e2)
	else
		local e2=Effect.CreateEffect(c)
		e2:SetDescription(aux.Stringid(id,1))
		e2:SetCategory(CATEGORY_SPECIAL_SUMMON+CATEGORY_FUSION_SUMMON)
		e2:SetType(EFFECT_TYPE_IGNITION)
		e2:SetRange(LOCATION_GRAVE)
		e2:SetCountLimit(1,id+o)
		e2:SetCost(aux.bfgcost)
		e2:SetTarget(s.fustg)
		e2:SetOperation(s.fusop)
		c:RegisterEffect(e2)
	end
end
if FusionSpell then
	function s.fs_fusfilter(c)
		return c:IsRace(RACE_ILLUSION)
	end
	--the spell's own materials: its controller's monsters, and the opponent's tokens
	function s.fs_matfilter(c,e,tp)
		return c:IsControler(tp) or c:IsType(TYPE_TOKEN)
	end
	--「トークンを含む」: a token among the materials, the opponent's one 「その際」 allows too (as FAQ 24233, ヤミー★スナッチー)
	function s.fs_fcheck(tp,mg,fc,mg_all)
		return mg_all:IsExists(Card.IsType,1,nil,TYPE_TOKEN)
	end
end
function s.tkfilter(c,tp)
	local p=c:GetControler()
	return Duel.GetLocationCount(p,LOCATION_MZONE)>0
		and Duel.IsPlayerCanSpecialSummonMonster(tp,id+o,0x2f5,TYPES_TOKEN_MONSTER,0,0,1,RACE_ILLUSION,ATTRIBUTE_LIGHT,POS_FACEUP_DEFENSE,p)
end
function s.tktg(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
	if chkc then return chkc:IsLocation(LOCATION_MZONE) and s.tkfilter(chkc,tp) end
	if chk==0 then return Duel.IsExistingTarget(s.tkfilter,tp,LOCATION_MZONE,LOCATION_MZONE,1,nil,tp) end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_TARGET)
	Duel.SelectTarget(tp,s.tkfilter,tp,LOCATION_MZONE,LOCATION_MZONE,1,1,nil,tp)
	Duel.SetOperationInfo(0,CATEGORY_TOKEN,nil,1,0,0)
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,1,0,0)
end
function s.tkop(e,tp,eg,ep,ev,re,r,rp)
	local tc=Duel.GetFirstTarget()
	if not tc:IsRelateToChain() then return end
	local p=tc:GetControler()
	if Duel.GetLocationCount(p,LOCATION_MZONE)<=0
		or not Duel.IsPlayerCanSpecialSummonMonster(tp,id+o,0x2f5,TYPES_TOKEN_MONSTER,0,0,1,RACE_ILLUSION,ATTRIBUTE_LIGHT,POS_FACEUP_DEFENSE,p) then return end
	local token=Duel.CreateToken(tp,id+o)
	Duel.SpecialSummon(token,0,tp,p,false,false,POS_FACEUP_DEFENSE)
end
function s.matfilter(c,e,tp)
	return c:IsOnField() and c:IsCanBeFusionMaterial()
		and (not e or not c:IsImmuneToEffect(e))
		and (c:IsControler(tp) or c:IsType(TYPE_TOKEN) and c:IsFaceup())
end
function s.fusmat(e,tp)
	return Duel.GetMatchingGroup(s.matfilter,tp,LOCATION_MZONE,LOCATION_MZONE,nil,e,tp)
end
function s.tkmat(c,tp)
	return c:IsControler(tp) and c:IsType(TYPE_TOKEN)
end
function s.fcheck(tp,sg,fc)
	return sg:IsExists(s.tkmat,1,nil,tp)
end
function s.fusfilter(c,e,tp,m,f,chkf)
	return c:IsType(TYPE_FUSION) and c:IsRace(RACE_ILLUSION) and (not f or f(c))
		and c:IsCanBeSpecialSummoned(e,SUMMON_TYPE_FUSION,tp,false,false) and c:CheckFusionMaterial(m,nil,chkf)
end
function s.fusres(e,tp,mg)
	local chkf=tp
	aux.FCheckAdditional=s.fcheck
	local res=Duel.IsExistingMatchingCard(s.fusfilter,tp,LOCATION_EXTRA,0,1,nil,e,tp,mg,nil,chkf)
	if not res then
		local ce=Duel.GetChainMaterial(tp)
		if ce~=nil then
			local fgroup=ce:GetTarget()
			local mg2=fgroup(ce,e,tp)
			local mf=ce:GetValue()
			res=Duel.IsExistingMatchingCard(s.fusfilter,tp,LOCATION_EXTRA,0,1,nil,e,tp,mg2,mf,chkf)
		end
	end
	aux.FCheckAdditional=nil
	return res
end
function s.fustg(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return s.fusres(e,tp,s.fusmat(e,tp)) end
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,1,tp,LOCATION_EXTRA)
end
function s.fusop(e,tp,eg,ep,ev,re,r,rp)
	local chkf=tp
	local mg1=s.fusmat(e,tp)
	aux.FCheckAdditional=s.fcheck
	local sg1=Duel.GetMatchingGroup(s.fusfilter,tp,LOCATION_EXTRA,0,nil,e,tp,mg1,nil,chkf)
	local mg2=nil
	local sg2=nil
	local ce=Duel.GetChainMaterial(tp)
	if ce~=nil then
		local fgroup=ce:GetTarget()
		mg2=fgroup(ce,e,tp)
		local mf=ce:GetValue()
		sg2=Duel.GetMatchingGroup(s.fusfilter,tp,LOCATION_EXTRA,0,nil,e,tp,mg2,mf,chkf)
	end
	if sg1:GetCount()>0 or (sg2~=nil and sg2:GetCount()>0) then
		local sg=sg1:Clone()
		if sg2 then sg:Merge(sg2) end
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_SPSUMMON)
		local tg=sg:Select(tp,1,1,nil)
		local tc=tg:GetFirst()
		if sg1:IsContains(tc) and (sg2==nil or not sg2:IsContains(tc) or ce and not Duel.SelectYesNo(tp,ce:GetDescription())) then
			local mat=Duel.SelectFusionMaterial(tp,tc,mg1,nil,chkf)
			tc:SetMaterial(mat)
			Duel.SendtoGrave(mat,REASON_EFFECT+REASON_MATERIAL+REASON_FUSION)
			Duel.BreakEffect()
			Duel.SpecialSummon(tc,SUMMON_TYPE_FUSION,tp,tp,false,false,POS_FACEUP)
		elseif ce then
			local mat=Duel.SelectFusionMaterial(tp,tc,mg2,nil,chkf)
			local fop=ce:GetOperation()
			fop(ce,e,tp,tc,mat)
		end
		tc:CompleteProcedure()
	end
	aux.FCheckAdditional=nil
end
