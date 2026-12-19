--アマゾネスの誇り
local s,id,o=GetID()
function s.initial_effect(c)
	aux.AddCodeList(c,76812113)
	--Activate
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_SPECIAL_SUMMON+CATEGORY_FUSION_SUMMON+CATEGORY_TODECK+CATEGORY_GRAVE_ACTION)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetCountLimit(1,id)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
	--atk
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetCategory(CATEGORY_ATKCHANGE)
	e2:SetType(EFFECT_TYPE_IGNITION)
	e2:SetRange(LOCATION_GRAVE)
	e2:SetProperty(EFFECT_FLAG_CARD_TARGET)
	e2:SetCountLimit(1,id+o)
	e2:SetCost(aux.bfgcost)
	e2:SetTarget(s.atktg)
	e2:SetOperation(s.atkop)
	c:RegisterEffect(e2)
end
function s.fufilter1(c,e)
	return c:IsAbleToDeck() and not c:IsImmuneToEffect(e)
end
function s.exfilter1(c,e)
	return c:IsFaceupEx() and c:IsType(TYPE_MONSTER) and c:IsCanBeFusionMaterial() and c:IsAbleToDeck() and not c:IsImmuneToEffect(e)
end
function s.amzfilter(c)
	return c:IsFaceup() and c:IsSetCard(0x4) and c:IsType(TYPE_MONSTER)
end
function s.excon(tp)
	return Duel.IsExistingMatchingCard(s.amzfilter,tp,LOCATION_MZONE+LOCATION_GRAVE,0,1,nil)
end
function s.getmat(e,tp)
	local mg=Duel.GetFusionMaterial(tp):Filter(s.fufilter1,nil,e)
	if s.excon(tp) then
		local ex=Duel.GetMatchingGroup(s.exfilter1,tp,LOCATION_GRAVE+LOCATION_REMOVED,0,nil,e)
		mg:Merge(ex)
	end
	return mg
end
function s.filter2(c,e,tp,m,f,chkf)
	return c:IsType(TYPE_FUSION) and c:IsAttribute(ATTRIBUTE_WIND+ATTRIBUTE_EARTH) and (not f or f(c))
		and c:IsCanBeSpecialSummoned(e,SUMMON_TYPE_FUSION,tp,false,false) and c:CheckFusionMaterial(m,nil,chkf)
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then
		if FusionSpell then
			return s.fs_fusion_effect(e:GetHandler()):GetTarget()(e,tp,eg,ep,ev,re,r,rp,0)
		else
			local chkf=tp
			local mg1=s.getmat(e,tp)
			local res=Duel.IsExistingMatchingCard(s.filter2,tp,LOCATION_EXTRA,0,1,nil,e,tp,mg1,nil,chkf)
			if not res then
				local ce=Duel.GetChainMaterial(tp)
				if ce~=nil then
					local fgroup=ce:GetTarget()
					local mg2=fgroup(ce,e,tp)
					local mf=ce:GetValue()
					res=Duel.IsExistingMatchingCard(s.filter2,tp,LOCATION_EXTRA,0,1,nil,e,tp,mg2,mf,chkf)
				end
			end
			return res
		end
	end
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,1,tp,LOCATION_EXTRA)
	Duel.SetOperationInfo(0,CATEGORY_TODECK,nil,1,tp,LOCATION_HAND+LOCATION_MZONE+LOCATION_GRAVE+LOCATION_REMOVED)
end
function s.cffilter(c)
	return c:IsFacedown() or c:IsLocation(LOCATION_HAND)
end
function s.hfilter(c)
	return c:IsLocation(LOCATION_GRAVE+LOCATION_REMOVED) or (c:IsLocation(LOCATION_MZONE) and c:IsFaceup())
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	if FusionSpell then
		s.fs_fusion_effect(e:GetHandler()):GetOperation()(e,tp,eg,ep,ev,re,r,rp)
	else
		local chkf=tp
		local mg1=s.getmat(e,tp)
		local sg1=Duel.GetMatchingGroup(s.filter2,tp,LOCATION_EXTRA,0,nil,e,tp,mg1,nil,chkf)
		local mg2=nil
		local sg2=nil
		local ce=Duel.GetChainMaterial(tp)
		if ce~=nil then
			local fgroup=ce:GetTarget()
			mg2=fgroup(ce,e,tp)
			local mf=ce:GetValue()
			sg2=Duel.GetMatchingGroup(s.filter2,tp,LOCATION_EXTRA,0,nil,e,tp,mg2,mf,chkf)
		end
		if sg1:GetCount()>0 or (sg2~=nil and sg2:GetCount()>0) then
			local sg=sg1:Clone()
			if sg2 then sg:Merge(sg2) end
			::cancel::
			Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_SPSUMMON)
			local tg=sg:Select(tp,1,1,nil)
			local tc=tg:GetFirst()
			if sg1:IsContains(tc) and (sg2==nil or not sg2:IsContains(tc) or ce and not Duel.SelectYesNo(tp,ce:GetDescription())) then
				local mat1=Duel.SelectFusionMaterial(tp,tc,mg1,nil,chkf)
				if #mat1==0 then goto cancel end
				tc:SetMaterial(mat1)
				if mat1:IsExists(s.cffilter,1,nil) then
					local cg=mat1:Filter(s.cffilter,nil)
					Duel.ConfirmCards(1-tp,cg)
				end
				if mat1:IsExists(s.hfilter,1,nil) then
					local cg=mat1:Filter(s.hfilter,nil)
					Duel.HintSelection(cg)
				end
				Duel.SendtoDeck(mat1,nil,SEQ_DECKSHUFFLE,REASON_EFFECT+REASON_MATERIAL+REASON_FUSION)
				Duel.BreakEffect()
				Duel.SpecialSummon(tc,SUMMON_TYPE_FUSION,tp,tp,false,false,POS_FACEUP)
			elseif ce then
				local mat2=Duel.SelectFusionMaterial(tp,tc,mg2,nil,chkf)
				if #mat2==0 then goto cancel end
				local fop=ce:GetOperation()
				fop(ce,e,tp,tc,mat2)
			end
			tc:CompleteProcedure()
		end
	end
end
function s.atkfilter(c)
	return c:IsFaceup() and c:IsSetCard(0x4)
end
function s.atktg(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
	if chkc then return chkc:IsLocation(LOCATION_MZONE) and chkc:IsControler(tp) and s.atkfilter(chkc) end
	if chk==0 then return Duel.IsExistingTarget(s.atkfilter,tp,LOCATION_MZONE,0,1,nil)
		and Duel.IsExistingMatchingCard(s.harpiefilter,tp,LOCATION_GRAVE,0,1,nil) end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_FACEUP)
	local g=Duel.SelectTarget(tp,s.atkfilter,tp,LOCATION_MZONE,0,1,1,nil)
	Duel.SetOperationInfo(0,CATEGORY_ATKCHANGE,g,1,0,0)
end
function s.harpiefilter(c)
	return c:IsCode(76812113)
end
function s.atkop(e,tp,eg,ep,ev,re,r,rp)
	local tc=Duel.GetFirstTarget()
	if tc:IsRelateToChain() and tc:IsFaceup() and tc:IsControler(tp) then
		local ct=Duel.GetMatchingGroupCount(s.harpiefilter,tp,LOCATION_GRAVE,0,nil)
		local e1=Effect.CreateEffect(e:GetHandler())
		e1:SetType(EFFECT_TYPE_SINGLE)
		e1:SetCode(EFFECT_UPDATE_ATTACK)
		e1:SetValue(ct*500)
		e1:SetReset(RESET_EVENT+RESETS_STANDARD)
		tc:RegisterEffect(e1)
	end
end
if FusionSpell then
	--"地・風属性の融合モンスター１体を融合召喚する"
	function s.fs_fusfilter(c)
		return c:IsAttribute(ATTRIBUTE_WIND+ATTRIBUTE_EARTH)
	end
	--"自分の手札・フィールドのモンスターを融合素材としてデッキに戻し…自分のフィールドか墓地に「アマゾネス」モンスターが
	--存在する場合、自分の墓地・除外状態のモンスターも融合素材とする事ができる"
	function s.fs_amazoness(c)
		return c:IsFaceup() and c:IsSetCard(0x4) and c:IsType(TYPE_MONSTER)
	end
	function s.fs_pre_select_mat_location(tc,tp)
		local location=LOCATION_HAND|LOCATION_MZONE
		if Duel.IsExistingMatchingCard(s.fs_amazoness,tp,LOCATION_MZONE+LOCATION_GRAVE,0,1,nil) then
			location=location|LOCATION_GRAVE|LOCATION_REMOVED
		end
		return location
	end
	function s.fs_fusion_effect(c)
		return FusionSpell.CreateSummonEffect(c,{
			fusfilter=s.fs_fusfilter,
			pre_select_mat_location=s.fs_pre_select_mat_location,
			mat_operation_code_map={
				{ [LOCATION_DECK]=FusionSpell.FUSION_OPERATION_GRAVE },
				{ [0xff]=FusionSpell.FUSION_OPERATION_SHUFFLE }
			}
		})
	end
end
