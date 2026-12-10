--ハッピィニャ！プププニコール！！
local s,id,o=GetID()
function s.initial_effect(c)
	aux.AddCodeList(c,101308115)
	c:EnableReviveLimit()
	aux.AddXyzProcedure(c,nil,8,2,s.ovfilter,aux.Stringid(id,2),99,s.xyzop)
	--attach
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetType(EFFECT_TYPE_IGNITION)
	e1:SetProperty(EFFECT_FLAG_CARD_TARGET)
	e1:SetRange(LOCATION_MZONE)
	e1:SetCountLimit(1)
	e1:SetTarget(s.ovtg)
	e1:SetOperation(s.ovop)
	c:RegisterEffect(e1)
	--change effect
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetType(EFFECT_TYPE_QUICK_O)
	e2:SetCode(EVENT_CHAINING)
	e2:SetRange(LOCATION_MZONE)
	e2:SetCountLimit(1,EFFECT_COUNT_CODE_CHAIN)
	e2:SetCondition(s.chcon)
	e2:SetCost(s.chcost)
	e2:SetTarget(s.chtg)
	e2:SetOperation(s.chop)
	c:RegisterEffect(e2)
end
function s.anytoken(c)
	return c:IsFaceup() and c:IsType(TYPE_TOKEN)
end
function s.ovfilter(c)
	return c:IsFaceup() and c:IsLevel(8) and c:IsSetCard(0x2f5)
end
function s.xyzop(e,tp,chk)
	if chk==0 then return Duel.IsExistingMatchingCard(s.anytoken,tp,LOCATION_ONFIELD,LOCATION_ONFIELD,1,nil) end
end
function s.xfilter(c,e)
	return c:IsFaceup() and c:IsSetCard(0x2f5) and c:IsType(TYPE_MONSTER) and s.xfilter2(c,e)
end
function s.xfilter2(c,e)
	return c:IsCanOverlay() and not c:IsImmuneToEffect(e)
end
function s.ovtg(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
	local c=e:GetHandler()
	if chkc then return s.xfilter(chkc,e) end
	if chk==0 then return c:IsType(TYPE_XYZ)
		and Duel.IsExistingTarget(s.xfilter,tp,LOCATION_MZONE,0,1,c,e) end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_XMATERIAL)
	Duel.SelectTarget(tp,s.xfilter,tp,LOCATION_MZONE,0,1,3,c,e)
end
function s.ovop(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	local g=Duel.GetTargetsRelateToChain():Filter(s.xfilter2,nil,e)
	if not (c:IsRelateToChain() and c:IsType(TYPE_XYZ) and g:GetCount()>0) then return end
	local tc=g:GetFirst()
	while tc do
		local og=tc:GetOverlayGroup()
		if og:GetCount()>0 then
			Duel.SendtoGrave(og,REASON_RULE)
		end
		tc=g:GetNext()
	end
	Duel.Overlay(c,g)
end
function s.chcon(e,tp,eg,ep,ev,re,r,rp)
	return rp==1-tp and re:IsActiveType(TYPE_MONSTER)
end
function s.chcost(e,tp,eg,ep,ev,re,r,rp,chk)
	local c=e:GetHandler()
	if chk==0 then return c:CheckRemoveOverlayCard(tp,1,REASON_COST) end
	c:RemoveOverlayCard(tp,1,1,REASON_COST)
end
function s.tkfilter(c)
	return c:IsFaceup() and c:IsCode(101308115)
end
function s.chtg(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return Duel.IsExistingMatchingCard(s.tkfilter,tp,LOCATION_MZONE,LOCATION_MZONE,1,nil) end
end
function s.chop(e,tp,eg,ep,ev,re,r,rp)
	local g=Group.CreateGroup()
	Duel.ChangeTargetCard(ev,g)
	Duel.ChangeChainOperation(ev,s.repop)
end
function s.repop(e,tp,eg,ep,ev,re,r,rp)
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_DESTROY)
	local g=Duel.SelectMatchingCard(tp,s.tkfilter,tp,LOCATION_MZONE,LOCATION_MZONE,1,1,nil)
	if g:GetCount()>0 then
		Duel.HintSelection(g)
		Duel.Destroy(g,REASON_EFFECT)
	end
end
